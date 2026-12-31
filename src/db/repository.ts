import type { PGlite } from '@electric-sql/pglite';
import { computeAuditEntryHash, GENESIS_HASH, sha256Hex } from './crypto.js';
import { SCHEMA_SQL } from './schema.js';
import { seedDatabase } from './seed.js';
import type {
  AttendanceStatus,
  AuditEntry,
  Channel,
  ClassRoom,
  EcoPayInvoice,
  EcoPayPayment,
  LedgerVerificationResult,
  Locale,
  Member,
  MessageRow,
  PaymentMethod,
  StudentRow,
} from './types.js';

export interface SqlQueryResult {
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
  elapsedMs: number;
}

/**
 * Initializes schema and seeds data if the database is empty.
 */
export async function initDatabase(db: PGlite): Promise<void> {
  const tblRes = await db.query<{ rel: string | null }>(
    `SELECT to_regclass('public.members')::text AS rel;`
  );
  if (!tblRes.rows[0]?.rel) {
    await db.exec(SCHEMA_SQL);
  }
  const res = await db.query<{ count: string }>('SELECT COUNT(*)::text AS count FROM members;');
  if (Number(res.rows[0]?.count ?? 0) === 0) {
    await seedDatabase(db);
  }
}

async function appendAudit(
  db: PGlite,
  actor: Member,
  action: string,
  tableName: string,
  recordPk: string,
  payload: unknown
): Promise<AuditEntry> {
  const lastRes = await db.query<{ seq: number; entry_hash: string }>(
    'SELECT seq, entry_hash FROM audit_chain ORDER BY seq DESC LIMIT 1;'
  );
  const last = lastRes.rows[0];
  const seq = last ? Number(last.seq) + 1 : 1;
  const prevHash = last ? last.entry_hash : GENESIS_HASH;
  const payloadJson = JSON.stringify(payload);
  const entryHash = await computeAuditEntryHash({
    seq,
    actor_id: actor.id,
    actor_role: actor.role,
    action,
    table_name: tableName,
    record_pk: recordPk,
    payload_json: payloadJson,
    prev_hash: prevHash,
  });

  const ins = await db.query<AuditEntry>(
    `INSERT INTO audit_chain (seq, actor_id, actor_role, action, table_name, record_pk, payload_json, prev_hash, entry_hash)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING seq, actor_id, actor_role, action, table_name, record_pk, payload_json, prev_hash, entry_hash, created_at::text;`,
    [seq, actor.id, actor.role, action, tableName, recordPk, payloadJson, prevHash, entryHash]
  );
  return ins.rows[0];
}

export async function getMembers(db: PGlite): Promise<Member[]> {
  const res = await db.query<Member>(
    'SELECT id, user_id, full_name, role, department, email, phone, locale FROM members ORDER BY id;'
  );
  return res.rows;
}

/**
 * Authenticates a member against PostgreSQL using their User ID and SHA-256 hashed password.
 * Appends a MEMBER_LOGIN record to the cryptographic audit chain upon success.
 */
export async function authenticateMember(
  db: PGlite,
  userId: string,
  password: string
): Promise<Member> {
  const cleanId = userId.trim().toLowerCase();
  if (!cleanId || !password) {
    throw new Error('User ID and password are required.');
  }
  const enteredHash = await sha256Hex(password);
  const res = await db.query<Member & { password_hash: string }>(
    `SELECT id, user_id, password_hash, full_name, role, department, email, phone, locale
     FROM members
     WHERE LOWER(user_id) = $1
     LIMIT 1;`,
    [cleanId]
  );
  const row = res.rows[0];
  if (!row || row.password_hash !== enteredHash) {
    throw new Error('Invalid User ID or password.');
  }
  const member: Member = {
    id: row.id,
    user_id: row.user_id,
    full_name: row.full_name,
    role: row.role,
    department: row.department,
    email: row.email,
    phone: row.phone,
    locale: row.locale,
  };
  await appendAudit(db, member, 'MEMBER_LOGIN', 'members', member.user_id, {
    user_id: member.user_id,
    role: member.role,
  });
  return member;
}

export async function getClasses(db: PGlite, actor: Member): Promise<ClassRoom[]> {
  const where = actor.role === 'teacher' ? 'WHERE c.teacher_id = $1' : '';
  const params = actor.role === 'teacher' ? [actor.id] : [];
  const res = await db.query<ClassRoom>(
    `SELECT c.id, c.name, c.grade_level, c.room_code, c.teacher_id, m.full_name AS teacher_name
     FROM classes c
     JOIN members m ON m.id = c.teacher_id
     ${where}
     ORDER BY c.id;`,
    params
  );
  return res.rows;
}

/**
 * Role-scoped student roster for a specific date (YYYY-MM-DD).
 * Parents only see their own children; teachers only see their assigned classes.
 */
export async function getStudentsForDate(
  db: PGlite,
  actor: Member,
  attDate: string,
  classId?: number
): Promise<StudentRow[]> {
  const clauses: string[] = [];
  const params: unknown[] = [attDate];

  if (actor.role === 'parent') {
    params.push(actor.id);
    clauses.push(`s.parent_id = $${params.length}`);
  } else if (actor.role === 'teacher') {
    params.push(actor.id);
    clauses.push(`c.teacher_id = $${params.length}`);
  }
  if (classId) {
    params.push(classId);
    clauses.push(`s.class_id = $${params.length}`);
  }

  const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const res = await db.query<StudentRow>(
    `SELECT
       s.id,
       s.full_name,
       s.student_code,
       s.class_id,
       c.name AS class_name,
       c.grade_level,
       c.room_code,
       s.parent_id,
       p.full_name AS parent_name,
       p.phone AS parent_phone,
       s.guardian_relation,
       s.emergency_note,
       s.enrollment_status,
       s.tuition_annual_htg,
       a.status AS today_status,
       COALESCE(a.note, '') AS today_note
     FROM students s
     JOIN classes c ON c.id = s.class_id
     JOIN members p ON p.id = s.parent_id
     LEFT JOIN attendance a ON a.student_id = s.id AND a.att_date = $1::date
     ${whereSql}
     ORDER BY c.id, s.full_name;`,
    params
  );
  return res.rows;
}

/**
 * Transactional attendance marking with idempotent parent alert generation.
 * - Rejects unauthorized roles (parents/treasurers cannot mark attendance).
 * - Tapping the same status twice does NOT send duplicate alerts.
 * - Changing from late/absent back to present sends a clean correction notice.
 */
export async function markAttendance(
  db: PGlite,
  actor: Member,
  studentId: number,
  attDate: string,
  status: AttendanceStatus,
  note = '',
  locale: Locale = 'en'
): Promise<{ alerted: boolean; corrected: boolean }> {
  if (actor.role !== 'director' && actor.role !== 'teacher') {
    throw new Error('Access denied: only teachers or directors can record attendance.');
  }

  // Verify student scope
  const stRes = await db.query<{ id: number; full_name: string; teacher_id: number }>(
    `SELECT s.id, s.full_name, c.teacher_id
     FROM students s
     JOIN classes c ON c.id = s.class_id
     WHERE s.id = $1;`,
    [studentId]
  );
  const student = stRes.rows[0];
  if (!student) throw new Error('Student not found.');
  if (actor.role === 'teacher' && student.teacher_id !== actor.id) {
    throw new Error('Access denied: student belongs to another teacher class.');
  }

  let alerted = false;
  let corrected = false;

  await db.exec('BEGIN;');
  try {
    const prevRes = await db.query<{ status: AttendanceStatus }>(
      'SELECT status FROM attendance WHERE student_id = $1 AND att_date = $2::date;',
      [studentId, attDate]
    );
    const prevStatus = prevRes.rows[0]?.status ?? null;

    if (prevStatus === status && !note) {
      await db.exec('COMMIT;');
      return { alerted: false, corrected: false };
    }

    await db.query(
      `INSERT INTO attendance (student_id, att_date, status, note, updated_by, updated_at)
       VALUES ($1, $2::date, $3, $4, $5, NOW())
       ON CONFLICT (student_id, att_date)
       DO UPDATE SET status = EXCLUDED.status, note = EXCLUDED.note, updated_by = EXCLUDED.updated_by, updated_at = NOW();`,
      [studentId, attDate, status, note.trim(), actor.id]
    );

    if ((status === 'late' || status === 'absent') && prevStatus !== status) {
      const labelFr = status === 'absent' ? 'ABSENT(E)' : 'EN RETARD';
      const labelEn = status === 'absent' ? 'ABSENT' : 'LATE';
      const suffix = note.trim() ? ` — ${note.trim()}` : '';
      const body =
        locale === 'fr'
          ? `Alerte présence (${attDate}) : ${student.full_name} marqué(e) ${labelFr}${suffix}.`
          : `Attendance Alert (${attDate}): ${student.full_name} marked ${labelEn}${suffix}.`;
      await db.query(
        `INSERT INTO messages (channel_slug, student_id, sender_id, sender_role, msg_type, body, metadata_json)
         VALUES ('student-thread', $1, $2, $3, 'system_alert', $4, $5);`,
        [studentId, actor.id, actor.role, body, JSON.stringify({ status, attDate })]
      );
      alerted = true;
    } else if (status === 'present' && (prevStatus === 'late' || prevStatus === 'absent')) {
      const body =
        locale === 'fr'
          ? `Correction (${attDate}) : ${student.full_name} est maintenant marqué(e) PRÉSENT(E).`
          : `Attendance Correction (${attDate}): ${student.full_name} is now marked PRESENT.`;
      await db.query(
        `INSERT INTO messages (channel_slug, student_id, sender_id, sender_role, msg_type, body, metadata_json)
         VALUES ('student-thread', $1, $2, $3, 'system_alert', $4, $5);`,
        [studentId, actor.id, actor.role, body, JSON.stringify({ status, attDate, corrected: true })]
      );
      corrected = true;
    }

    await appendAudit(db, actor, 'ATTENDANCE_MARKED', 'attendance', `${studentId}:${attDate}`, {
      student_id: studentId,
      att_date: attDate,
      prev_status: prevStatus,
      new_status: status,
      alerted,
      corrected,
    });

    await db.exec('COMMIT;');
    return { alerted, corrected };
  } catch (err) {
    await db.exec('ROLLBACK;');
    throw err;
  }
}

export async function getChannels(db: PGlite, actor: Member): Promise<Channel[]> {
  const res = await db.query<Channel>('SELECT slug, title_en, title_fr, category, min_role FROM channels ORDER BY slug;');
  const unreadRes = await db.query<{ channel_slug: string; cnt: string }>(
    actor.role === 'parent'
      ? `SELECT m.channel_slug, COUNT(*)::text AS cnt
         FROM messages m
         LEFT JOIN students s ON s.id = m.student_id
         WHERE m.read_at IS NULL AND m.sender_id <> $1 AND (m.student_id IS NULL OR s.parent_id = $1)
         GROUP BY m.channel_slug;`
      : `SELECT m.channel_slug, COUNT(*)::text AS cnt
         FROM messages m
         WHERE m.read_at IS NULL AND m.sender_id <> $1
         GROUP BY m.channel_slug;`,
    [actor.id]
  );
  const map = new Map(unreadRes.rows.map((r) => [r.channel_slug, Number(r.cnt)]));
  return res.rows.map((c) => ({ ...c, unread_count: map.get(c.slug) ?? 0 }));
}

export async function getMessages(
  db: PGlite,
  actor: Member,
  channelSlug: string,
  studentId?: number | null
): Promise<MessageRow[]> {
  const clauses: string[] = ['m.channel_slug = $1'];
  const params: unknown[] = [channelSlug];

  if (studentId) {
    params.push(studentId);
    clauses.push(`m.student_id = $${params.length}`);
  }
  if (actor.role === 'parent') {
    params.push(actor.id);
    clauses.push(`(m.student_id IS NULL OR s.parent_id = $${params.length})`);
  } else if (actor.role === 'teacher') {
    params.push(actor.id);
    clauses.push(`(m.student_id IS NULL OR c.teacher_id = $${params.length})`);
  }

  const res = await db.query<MessageRow>(
    `SELECT
       m.id,
       m.channel_slug,
       m.student_id,
       s.full_name AS student_name,
       m.sender_id,
       u.full_name AS sender_name,
       m.sender_role,
       m.msg_type,
       m.body,
       m.metadata_json,
       m.pinned,
       m.read_at::text,
       m.created_at::text
     FROM messages m
     JOIN members u ON u.id = m.sender_id
     LEFT JOIN students s ON s.id = m.student_id
     LEFT JOIN classes c ON c.id = s.class_id
     WHERE ${clauses.join(' AND ')}
     ORDER BY m.pinned DESC, m.id ASC;`,
    params
  );
  return res.rows;
}

export async function sendMessage(
  db: PGlite,
  actor: Member,
  params: {
    channelSlug: string;
    studentId?: number | null;
    body: string;
    msgType?: 'text' | 'announcement';
    pinned?: boolean;
  }
): Promise<MessageRow> {
  const trimmed = params.body.trim();
  if (!trimmed) throw new Error('Message body cannot be empty.');
  const msgType = params.msgType ?? 'text';
  if (msgType === 'announcement' && actor.role === 'parent') {
    throw new Error('Access denied: parents cannot publish community announcements.');
  }
  if (params.studentId && actor.role === 'parent') {
    const chk = await db.query<{ parent_id: number }>('SELECT parent_id FROM students WHERE id = $1;', [params.studentId]);
    if (chk.rows[0]?.parent_id !== actor.id) {
      throw new Error('Access denied: parents can only message on their own child thread.');
    }
  }

  await db.exec('BEGIN;');
  try {
    const ins = await db.query<{ id: number }>(
      `INSERT INTO messages (channel_slug, student_id, sender_id, sender_role, msg_type, body, pinned)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id;`,
      [params.channelSlug, params.studentId ?? null, actor.id, actor.role, msgType, trimmed, Boolean(params.pinned)]
    );
    const id = ins.rows[0].id;
    await appendAudit(db, actor, 'MESSAGE_SENT', 'messages', String(id), {
      channel: params.channelSlug,
      student_id: params.studentId ?? null,
      msg_type: msgType,
    });
    await db.exec('COMMIT;');

    const rows = await db.query<MessageRow>(
      `SELECT m.id, m.channel_slug, m.student_id, s.full_name AS student_name, m.sender_id,
              u.full_name AS sender_name, m.sender_role, m.msg_type, m.body, m.metadata_json,
              m.pinned, m.read_at::text, m.created_at::text
       FROM messages m
       JOIN members u ON u.id = m.sender_id
       LEFT JOIN students s ON s.id = m.student_id
       WHERE m.id = $1;`,
      [id]
    );
    return rows.rows[0];
  } catch (err) {
    await db.exec('ROLLBACK;');
    throw err;
  }
}

export async function markThreadRead(
  db: PGlite,
  actor: Member,
  channelSlug: string,
  studentId?: number | null
): Promise<number> {
  const res = studentId
    ? await db.query<{ id: number }>(
        `UPDATE messages SET read_at = NOW()
         WHERE channel_slug = $1 AND student_id = $2 AND sender_id <> $3 AND read_at IS NULL
         RETURNING id;`,
        [channelSlug, studentId, actor.id]
      )
    : await db.query<{ id: number }>(
        `UPDATE messages SET read_at = NOW()
         WHERE channel_slug = $1 AND student_id IS NULL AND sender_id <> $2 AND read_at IS NULL
         RETURNING id;`,
        [channelSlug, actor.id]
      );
  return res.rows.length;
}

export async function togglePinMessage(db: PGlite, actor: Member, messageId: number): Promise<void> {
  if (actor.role !== 'director' && actor.role !== 'teacher' && actor.role !== 'treasurer') {
    throw new Error('Access denied: only staff can pin announcements.');
  }
  await db.exec('BEGIN;');
  try {
    const res = await db.query<{ pinned: boolean }>(
      'UPDATE messages SET pinned = NOT pinned WHERE id = $1 RETURNING pinned;',
      [messageId]
    );
    if (!res.rows[0]) throw new Error('Message not found.');
    await appendAudit(db, actor, 'MESSAGE_PIN_TOGGLED', 'messages', String(messageId), {
      pinned: res.rows[0].pinned,
    });
    await db.exec('COMMIT;');
  } catch (err) {
    await db.exec('ROLLBACK;');
    throw err;
  }
}

export async function getInvoices(db: PGlite, actor: Member): Promise<EcoPayInvoice[]> {
  const where = actor.role === 'parent' ? 'WHERE s.parent_id = $1' : '';
  const params = actor.role === 'parent' ? [actor.id] : [];
  const res = await db.query<EcoPayInvoice>(
    `SELECT
       i.id,
       i.invoice_code,
       i.student_id,
       s.full_name AS student_name,
       c.name AS class_name,
       s.parent_id,
       p.full_name AS parent_name,
       i.title,
       i.amount_due,
       i.amount_paid,
       i.currency,
       i.status,
       i.due_date::text
     FROM ecopay_invoices i
     JOIN students s ON s.id = i.student_id
     JOIN classes c ON c.id = s.class_id
     JOIN members p ON p.id = s.parent_id
     ${where}
     ORDER BY CASE i.status WHEN 'pending' THEN 1 WHEN 'partial' THEN 2 ELSE 3 END, i.id;`,
    params
  );
  return res.rows;
}

export async function getPayments(db: PGlite, actor: Member): Promise<EcoPayPayment[]> {
  const where = actor.role === 'parent' ? 'WHERE s.parent_id = $1' : '';
  const params = actor.role === 'parent' ? [actor.id] : [];
  const res = await db.query<EcoPayPayment>(
    `SELECT
       pay.id,
       pay.invoice_id,
       i.invoice_code,
       s.full_name AS student_name,
       p.full_name AS parent_name,
       i.title AS invoice_title,
       pay.amount,
       i.currency,
       pay.method,
       pay.receipt_code,
       pay.recorded_by,
       u.full_name AS recorded_by_name,
       pay.payload_hash,
       pay.paid_at::text
     FROM ecopay_payments pay
     JOIN ecopay_invoices i ON i.id = pay.invoice_id
     JOIN students s ON s.id = i.student_id
     JOIN members p ON p.id = s.parent_id
     JOIN members u ON u.id = pay.recorded_by
     ${where}
     ORDER BY pay.id DESC;`,
    params
  );
  return res.rows;
}

export async function recordEcoPayPayment(
  db: PGlite,
  actor: Member,
  invoiceId: number,
  amount: number,
  method: PaymentMethod,
  locale: Locale = 'en'
): Promise<EcoPayPayment> {
  if (actor.role !== 'director' && actor.role !== 'treasurer') {
    throw new Error('Access denied: only Treasurer or Director can record EcoPay payments.');
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Payment amount must be greater than zero.');
  }

  await db.exec('BEGIN;');
  try {
    const invRes = await db.query<{
      id: number;
      invoice_code: string;
      student_id: number;
      title: string;
      amount_due: number;
      amount_paid: number;
      currency: 'HTG' | 'USD';
    }>('SELECT id, invoice_code, student_id, title, amount_due, amount_paid, currency FROM ecopay_invoices WHERE id = $1;', [
      invoiceId,
    ]);
    const inv = invRes.rows[0];
    if (!inv) throw new Error('Invoice not found.');

    const remaining = inv.amount_due - inv.amount_paid;
    if (amount > remaining) {
      throw new Error(`Overpayment rejected: remaining balance is ${remaining} ${inv.currency}.`);
    }

    const cntRes = await db.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM ecopay_payments;');
    const nextNum = Number(cntRes.rows[0]?.cnt ?? 0) + 1;
    const receiptCode = `ECP-2026-${String(nextNum).padStart(4, '0')}`;
    const payloadHash = await sha256Hex(`${receiptCode}|${invoiceId}|${amount}|${method}`);

    const payRes = await db.query<{ id: number }>(
      `INSERT INTO ecopay_payments (invoice_id, amount, method, receipt_code, recorded_by, payload_hash)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id;`,
      [invoiceId, amount, method, receiptCode, actor.id, payloadHash]
    );

    const newPaid = inv.amount_paid + amount;
    const newStatus = newPaid >= inv.amount_due ? 'paid' : 'partial';
    await db.query('UPDATE ecopay_invoices SET amount_paid = $1, status = $2 WHERE id = $3;', [
      newPaid,
      newStatus,
      invoiceId,
    ]);

    const receiptBody =
      locale === 'fr'
        ? `Reçu EcoPay ${receiptCode} (${method}) : ${amount.toLocaleString()} ${inv.currency} reçu pour ${inv.title}. Statut : ${newStatus.toUpperCase()}.`
        : `EcoPay Receipt ${receiptCode} (${method}): ${amount.toLocaleString()} ${inv.currency} received for ${inv.title}. Status: ${newStatus.toUpperCase()}.`;
    await db.query(
      `INSERT INTO messages (channel_slug, student_id, sender_id, sender_role, msg_type, body, metadata_json)
       VALUES ('student-thread', $1, $2, $3, 'ecopay_receipt', $4, $5);`,
      [
        inv.student_id,
        actor.id,
        actor.role,
        receiptBody,
        JSON.stringify({ receipt_code: receiptCode, amount, currency: inv.currency, method, hash: payloadHash }),
      ]
    );

    await appendAudit(db, actor, 'ECOPAY_PAYMENT_RECORDED', 'ecopay_payments', receiptCode, {
      invoice_id: invoiceId,
      invoice_code: inv.invoice_code,
      amount,
      method,
      new_status: newStatus,
      payload_hash: payloadHash,
    });

    await db.exec('COMMIT;');

    const full = await db.query<EcoPayPayment>(
      `SELECT pay.id, pay.invoice_id, i.invoice_code, s.full_name AS student_name, p.full_name AS parent_name,
              i.title AS invoice_title, pay.amount, i.currency, pay.method, pay.receipt_code, pay.recorded_by,
              u.full_name AS recorded_by_name, pay.payload_hash, pay.paid_at::text
       FROM ecopay_payments pay
       JOIN ecopay_invoices i ON i.id = pay.invoice_id
       JOIN students s ON s.id = i.student_id
       JOIN members p ON p.id = s.parent_id
       JOIN members u ON u.id = pay.recorded_by
       WHERE pay.id = $1;`,
      [payRes.rows[0].id]
    );
    return full.rows[0];
  } catch (err) {
    await db.exec('ROLLBACK;');
    throw err;
  }
}

export async function getAuditChain(db: PGlite): Promise<AuditEntry[]> {
  const res = await db.query<AuditEntry>(
    `SELECT a.seq, a.actor_id, m.full_name AS actor_name, a.actor_role, a.action,
            a.table_name, a.record_pk, a.payload_json, a.prev_hash, a.entry_hash, a.created_at::text
     FROM audit_chain a
     JOIN members m ON m.id = a.actor_id
     ORDER BY a.seq DESC;`
  );
  return res.rows;
}

export async function verifyAuditChain(db: PGlite): Promise<LedgerVerificationResult> {
  const res = await db.query<AuditEntry>(
    `SELECT seq, actor_id, actor_role, action, table_name, record_pk, payload_json, prev_hash, entry_hash, created_at::text
     FROM audit_chain
     ORDER BY seq ASC;`
  );
  const rows = res.rows;
  let expectedPrev = GENESIS_HASH;
  for (const row of rows) {
    if (row.prev_hash !== expectedPrev) {
      return {
        valid: false,
        totalEntries: rows.length,
        brokenAtSeq: row.seq,
        reason: `prev_hash mismatch at seq #${row.seq}`,
      };
    }
    const recomputed = await computeAuditEntryHash({
      seq: row.seq,
      actor_id: row.actor_id,
      actor_role: row.actor_role,
      action: row.action,
      table_name: row.table_name,
      record_pk: row.record_pk,
      payload_json: row.payload_json,
      prev_hash: row.prev_hash,
    });
    if (recomputed !== row.entry_hash) {
      return {
        valid: false,
        totalEntries: rows.length,
        brokenAtSeq: row.seq,
        reason: `SHA-256 digest mismatch at seq #${row.seq} (payload or metadata altered)`,
      };
    }
    expectedPrev = row.entry_hash;
  }
  return {
    valid: true,
    totalEntries: rows.length,
    brokenAtSeq: null,
    reason: `All ${rows.length} audit links verified against SHA-256 chain from genesis.`,
  };
}

/**
 * Sandboxed read-only PostgreSQL query runner for the SQL Workbench.
 * Only permits single-statement SELECT / WITH / EXPLAIN queries.
 */
export async function runReadOnlySql(db: PGlite, rawSql: string): Promise<SqlQueryResult> {
  const cleaned = rawSql.trim().replace(/;+\s*$/, '');
  if (!cleaned) throw new Error('Enter a SQL query first.');
  if (cleaned.includes(';')) {
    throw new Error('Only a single SQL statement is allowed in the read-only workbench.');
  }
  const upper = cleaned.replace(/\/\*[\s\S]*?\*\/|--[^\n]*/g, '').trim().toUpperCase();
  if (!upper.startsWith('SELECT') && !upper.startsWith('WITH') && !upper.startsWith('EXPLAIN')) {
    throw new Error('SQL Console is read-only: start with SELECT, WITH, or EXPLAIN.');
  }
  const forbidden = /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|GRANT|REVOKE|COPY)\b/;
  if (forbidden.test(upper)) {
    throw new Error('Write/DDL keywords are blocked in the read-only SQL Console.');
  }

  const t0 = performance.now();
  const res = await db.query<Record<string, unknown>>(cleaned);
  const elapsedMs = Math.round((performance.now() - t0) * 100) / 100;
  const columns = res.fields.map((f) => f.name);
  return {
    columns,
    rows: res.rows,
    rowCount: res.rows.length,
    elapsedMs,
  };
}

export async function getTableCounts(db: PGlite): Promise<{ table: string; rows: number }[]> {
  const tables = [
    'members',
    'classes',
    'students',
    'attendance',
    'channels',
    'messages',
    'ecopay_invoices',
    'ecopay_payments',
    'audit_chain',
  ];
  const counts: { table: string; rows: number }[] = [];
  for (const t of tables) {
    const r = await db.query<{ c: string }>(`SELECT COUNT(*)::text AS c FROM ${t};`);
    counts.push({ table: t, rows: Number(r.rows[0]?.c ?? 0) });
  }
  return counts;
}

export async function exportDatabaseSnapshot(db: PGlite): Promise<Record<string, unknown>> {
  const tables = [
    'members',
    'classes',
    'students',
    'attendance',
    'channels',
    'messages',
    'ecopay_invoices',
    'ecopay_payments',
    'audit_chain',
  ];
  const dump: Record<string, unknown> = {
    exportedAt: new Date().toISOString(),
    engine: 'PostgreSQL (PGlite WASM)',
    tables: {},
  };
  const bag = dump.tables as Record<string, unknown[]>;
  for (const t of tables) {
    const r = await db.query(`SELECT * FROM ${t};`);
    bag[t] = r.rows;
  }
  return dump;
}
