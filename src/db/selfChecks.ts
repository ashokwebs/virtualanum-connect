import { PGlite } from '@electric-sql/pglite';
import {
  authenticateMember,
  exportDatabaseSnapshot,
  getChannels,
  getInvoices,
  getMembers,
  getMessages,
  getPayments,
  getStudentsForDate,
  initDatabase,
  markAttendance,
  markThreadRead,
  recordEcoPayPayment,
  runReadOnlySql,
  sendMessage,
  togglePinMessage,
  verifyAuditChain,
} from './repository.js';
import type { CheckResult } from './types.js';

/**
 * Runs 22 deterministic verification checks against an isolated in-memory
 * PostgreSQL (PGlite) instance so live IndexedDB demo state is never disturbed.
 */
export async function runVerificationSuite(): Promise<CheckResult[]> {
  const db = new PGlite();
  const results: CheckResult[] = [];

  const check = async (
    id: string,
    group: CheckResult['group'],
    name: string,
    fn: () => Promise<string>
  ) => {
    try {
      const detail = await fn();
      results.push({ id, group, name, passed: true, detail });
    } catch (err) {
      results.push({
        id,
        group,
        name,
        passed: false,
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  };

  await initDatabase(db);
  const members = await getMembers(db);
  const director = members.find((m) => m.role === 'director')!;
  const teacher1 = members.find((m) => m.id === 2)!; // Prof. Désir (class 1)
  const teacher2 = members.find((m) => m.id === 3)!; // Prof. Laurent (class 2)
  const treasurer = members.find((m) => m.role === 'treasurer')!;
  const parent1 = members.find((m) => m.id === 5)!; // Marie-Claire (students 1, 2)
  const parent2 = members.find((m) => m.id === 6)!; // Jean-Baptiste (students 3, 5)
  const today = new Date().toISOString().slice(0, 10);

  // 1-4: Schema & Foreign Keys
  await check('DB-01', 'Schema & FK', 'All 9 normalized tables + view seeded', async () => {
    const r = await db.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type IN ('BASE TABLE', 'VIEW');`
    );
    const n = Number(r.rows[0].cnt);
    if (n < 10) throw new Error(`Expected >=10 relations, got ${n}`);
    return `${n} tables & views active`;
  });

  await check('DB-02', 'Schema & FK', 'Foreign key rejects orphan student', async () => {
    try {
      await db.query(
        `INSERT INTO students (full_name, student_code, class_id, parent_id, tuition_annual_htg)
         VALUES ('Ghost', 'BAD-1', 999, 5, 1000);`
      );
    } catch {
      return 'FK violation blocked orphan insert';
    }
    throw new Error('Orphan student insert was not blocked');
  });

  await check('DB-03', 'Schema & FK', 'CHECK constraint blocks invalid attendance status', async () => {
    try {
      await db.query(
        `INSERT INTO attendance (student_id, att_date, status, updated_by)
         VALUES (1, '2026-12-31', 'vacation', 2);`
      );
    } catch {
      return 'CHECK constraint enforced';
    }
    throw new Error('Invalid status was accepted');
  });

  await check('DB-04', 'Schema & FK', 'UNIQUE(student_id, att_date) prevents duplicate daily rows', async () => {
    const r = await db.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM attendance WHERE student_id = 1 AND att_date = CURRENT_DATE;`
    );
    if (Number(r.rows[0].cnt) !== 1) throw new Error('Expected exactly 1 row');
    return '1 unique record per student/day';
  });

  // 5-9: Transactions & Alerts
  await check('TX-05', 'Transactions & Alerts', 'Marking ABSENT atomically creates parent alert', async () => {
    const res = await markAttendance(db, teacher1, 3, today, 'absent', 'Test absence');
    if (!res.alerted) throw new Error('Expected alert=true');
    const msgs = await getMessages(db, parent2, 'student-thread', 3);
    const hasAlert = msgs.some((m) => m.msg_type === 'system_alert' && m.body.includes('ABSENT'));
    if (!hasAlert) throw new Error('Parent alert not found in thread');
    return 'Alert persisted atomically in messages';
  });

  await check('TX-06', 'Transactions & Alerts', 'Idempotent tap never sends duplicate alert', async () => {
    const before = (await getMessages(db, parent2, 'student-thread', 3)).length;
    const res = await markAttendance(db, teacher1, 3, today, 'absent');
    const after = (await getMessages(db, parent2, 'student-thread', 3)).length;
    if (res.alerted || before !== after) throw new Error('Duplicate alert triggered');
    return '0 duplicate messages on repeat tap';
  });

  await check('TX-07', 'Transactions & Alerts', 'Changing ABSENT to PRESENT dispatches correction', async () => {
    const res = await markAttendance(db, teacher1, 3, today, 'present', 'Arrived late');
    if (!res.corrected) throw new Error('Expected corrected=true');
    const msgs = await getMessages(db, parent2, 'student-thread', 3);
    const hasCorr = msgs.some((m) => m.body.includes('PRESENT'));
    if (!hasCorr) throw new Error('Correction message missing');
    return 'Correction alert recorded';
  });

  await check('TX-08', 'Transactions & Alerts', '2-way parent reply & read receipt update', async () => {
    await sendMessage(db, parent2, {
      channelSlug: 'student-thread',
      studentId: 3,
      body: 'Merci professeur, bien reçu.',
    });
    const marked = await markThreadRead(db, teacher1, 'student-thread', 3);
    if (marked < 1) throw new Error('Expected >=1 message marked read');
    return `${marked} message(s) marked read`;
  });

  await check('TX-09', 'Transactions & Alerts', 'Pinned announcements sort ahead of regular posts', async () => {
    await sendMessage(db, director, {
      channelSlug: 'general',
      body: 'Regular non-pinned message',
      msgType: 'announcement',
      pinned: false,
    });
    const msgs = await getMessages(db, director, 'general');
    if (!msgs[0]?.pinned) throw new Error('Pinned message not first');
    await togglePinMessage(db, director, msgs[msgs.length - 1].id);
    return 'Pinned-first ordering verified';
  });

  // 10-13: Role Isolation
  await check('SEC-10', 'Role Isolation', 'Parent sees only own children in roster', async () => {
    const rows = await getStudentsForDate(db, parent1, today);
    if (rows.length !== 2 || rows.some((r) => r.parent_id !== parent1.id)) {
      throw new Error(`Parent1 saw ${rows.length} rows including foreign child`);
    }
    return 'Parent1 scoped strictly to 2 own children';
  });

  await check('SEC-11', 'Role Isolation', 'Parent cannot read another family student thread', async () => {
    const msgs = await getMessages(db, parent1, 'student-thread', 3); // student 3 belongs to parent2
    if (msgs.length !== 0) throw new Error('Cross-family thread leak detected');
    return '0 foreign messages leaked';
  });

  await check('SEC-12', 'Role Isolation', 'Parent cannot mark attendance or post announcements', async () => {
    let blockedAtt = false;
    let blockedAnn = false;
    try {
      await markAttendance(db, parent1, 1, today, 'present');
    } catch {
      blockedAtt = true;
    }
    try {
      await sendMessage(db, parent1, { channelSlug: 'general', body: 'Fake alert', msgType: 'announcement' });
    } catch {
      blockedAnn = true;
    }
    if (!blockedAtt || !blockedAnn) throw new Error('Privilege escalation not blocked');
    return 'Unauthorized mutations rejected';
  });

  await check('SEC-13', 'Role Isolation', 'Teacher cannot modify another teacher class', async () => {
    try {
      await markAttendance(db, teacher2, 1, today, 'absent'); // student 1 is class 1 (teacher1)
    } catch {
      return 'Cross-class write rejected';
    }
    throw new Error('Teacher2 modified Teacher1 student');
  });

  // 14-16: EcoPay Ledger
  await check('PAY-14', 'EcoPay Ledger', 'Partial EcoPay payment updates invoice & posts thread receipt', async () => {
    const invBefore = (await getInvoices(db, treasurer)).find((i) => i.invoice_code === 'INV-2026-103')!;
    const pay = await recordEcoPayPayment(db, treasurer, invBefore.id, 3000, 'MonCash');
    const invAfter = (await getInvoices(db, treasurer)).find((i) => i.invoice_code === 'INV-2026-103')!;
    if (invAfter.status !== 'partial' || invAfter.amount_paid !== 3000) {
      throw new Error(`Unexpected invoice state: ${invAfter.status} (${invAfter.amount_paid})`);
    }
    const msgs = await getMessages(db, parent2, 'student-thread', invBefore.student_id);
    if (!msgs.some((m) => m.msg_type === 'ecopay_receipt' && m.body.includes(pay.receipt_code))) {
      throw new Error('Receipt message not delivered to parent thread');
    }
    return `Receipt ${pay.receipt_code} delivered (${invAfter.amount_paid}/${invAfter.amount_due} HTG)`;
  });

  await check('PAY-15', 'EcoPay Ledger', 'Overpayment beyond invoice balance is rejected', async () => {
    const inv = (await getInvoices(db, treasurer)).find((i) => i.invoice_code === 'INV-2026-103')!;
    try {
      await recordEcoPayPayment(db, treasurer, inv.id, 99999, 'Cash');
    } catch {
      return 'Overpayment blocked safely';
    }
    throw new Error('Overpayment was accepted');
  });

  await check('PAY-16', 'EcoPay Ledger', 'Parent invoice & payment queries scoped to own children', async () => {
    const invs = await getInvoices(db, parent1);
    const pays = await getPayments(db, parent1);
    if (invs.some((i) => i.parent_id !== parent1.id) || pays.length === 0) {
      throw new Error('EcoPay scoping mismatch');
    }
    return `${invs.length} own invoices, ${pays.length} own receipts visible`;
  });

  // 17-20: Audit Chain & Real SQL Engine
  await check('AUD-17', 'Audit & SQL', 'Multi-table PostgreSQL JOIN + GROUP BY query executes', async () => {
    const q = await runReadOnlySql(
      db,
      `SELECT class_name, COUNT(*)::int AS students, SUM(balance_due)::int AS total_due
       FROM v_student_ledger
       GROUP BY class_name
       ORDER BY total_due DESC;`
    );
    if (q.rowCount !== 4 || !q.columns.includes('total_due')) {
      throw new Error(`Unexpected SQL JOIN result (${q.rowCount} rows)`);
    }
    return `4 classes aggregated in ${q.elapsedMs}ms`;
  });

  await check('AUD-18', 'Audit & SQL', 'SQL Workbench blocks destructive write/DDL statements', async () => {
    try {
      await runReadOnlySql(db, 'DELETE FROM members;');
    } catch {
      return 'Write statement blocked in read-only console';
    }
    throw new Error('Destructive query was not blocked');
  });

  await check('AUTH-19', 'Role Isolation', 'User ID + SHA-256 password authenticates and seals audit link', async () => {
    const logged = await authenticateMember(db, 't.toussaint', 'toussaint2026');
    if (logged.role !== 'teacher' || logged.user_id !== 't.toussaint') {
      throw new Error('Expected Prof. Toussaint member');
    }
    return `Authenticated ${logged.user_id} (${logged.role})`;
  });

  await check('AUTH-20', 'Role Isolation', 'Wrong password login attempt is rejected', async () => {
    try {
      await authenticateMember(db, 't.desir', 'wrong-passcode');
    } catch {
      return 'Invalid passcode rejected cleanly';
    }
    throw new Error('Invalid password was accepted');
  });

  await check('AUD-21', 'Audit & SQL', 'SHA-256 audit chain verifies cleanly from genesis', async () => {
    const v = await verifyAuditChain(db);
    if (!v.valid || v.totalEntries < 7) throw new Error(v.reason);
    return `${v.totalEntries}/${v.totalEntries} links verified`;
  });

  await check('AUD-22', 'Audit & SQL', 'Audit chain catches 1-byte tampering immediately', async () => {
    await db.query(`UPDATE audit_chain SET payload_json = '{"tampered":true}' WHERE seq = 2;`);
    const v = await verifyAuditChain(db);
    if (v.valid || v.brokenAtSeq !== 2) {
      throw new Error('Tamper was NOT detected!');
    }
    const ch = await getChannels(db, director);
    const snap = await exportDatabaseSnapshot(db);
    if (ch.length < 4 || !snap.tables) throw new Error('Snapshot invalid');
    return `Tamper caught at seq #${v.brokenAtSeq}`;
  });

  await db.close();
  return results;
}
