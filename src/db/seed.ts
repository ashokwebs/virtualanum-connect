import type { PGlite } from '@electric-sql/pglite';
import { computeAuditEntryHash, GENESIS_HASH, sha256Hex } from './crypto.js';
import type { DemoAccountCredential } from './types.js';

export const DEMO_ACCOUNTS: DemoAccountCredential[] = [
  {
    user_id: 'dir.valcin',
    password: 'valcin2026',
    full_name: 'Dr. Lucner Valcin',
    role: 'director',
    department: 'Campus Administration',
  },
  {
    user_id: 't.desir',
    password: 'desir2026',
    full_name: 'Prof. Marc-Antoine Désir',
    role: 'teacher',
    department: 'Grade 6A · Sciences',
  },
  {
    user_id: 't.laurent',
    password: 'laurent2026',
    full_name: 'Prof. Sophia Laurent',
    role: 'teacher',
    department: 'Grade 12 · STEM',
  },
  {
    user_id: 'eco.francois',
    password: 'ecopay2026',
    full_name: 'Chantal François',
    role: 'treasurer',
    department: 'EcoPay Bursar Office',
  },
  {
    user_id: 'p.jean',
    password: 'parent2026',
    full_name: 'Marie-Claire Jean',
    role: 'parent',
    department: 'Parent · Lucas & Kensley',
  },
  {
    user_id: 'p.pierre',
    password: 'parent2026',
    full_name: 'Jean-Baptiste Pierre',
    role: 'parent',
    department: 'Parent · Daphné & Roody',
  },
  {
    user_id: 'p.joseph',
    password: 'parent2026',
    full_name: 'Nadège Joseph',
    role: 'parent',
    department: 'Parent · Samuel & Fabiola',
  },
  {
    user_id: 't.toussaint',
    password: 'toussaint2026',
    full_name: 'Prof. Jean-Rony Toussaint',
    role: 'teacher',
    department: 'Grade 8B · Humanities',
  },
  {
    user_id: 't.michel',
    password: 'michel2026',
    full_name: 'Prof. Vanessa Michel',
    role: 'teacher',
    department: 'Grade 10 · Commerce',
  },
  {
    user_id: 'p.noel',
    password: 'parent2026',
    full_name: 'Widler Noël',
    role: 'parent',
    department: 'Parent · Mélodie & Evens',
  },
  {
    user_id: 'p.charles',
    password: 'parent2026',
    full_name: 'Evelyne Charles',
    role: 'parent',
    department: 'Parent · Stevenson & Naïka',
  },
  {
    user_id: 'p.moise',
    password: 'parent2026',
    full_name: 'Reginald Moïse',
    role: 'parent',
    department: 'Parent · Woodeline',
  },
];

export async function seedDatabase(db: PGlite): Promise<void> {
  await db.exec(`
    TRUNCATE TABLE
      audit_chain,
      ecopay_payments,
      ecopay_invoices,
      messages,
      channels,
      attendance,
      students,
      classes,
      members
    RESTART IDENTITY CASCADE;
  `);

  // 1. Hash all member credentials in parallel, then batch-insert in one query (IDs 1..12)
  const memberSpecs: Array<{
    acct: DemoAccountCredential;
    email: string;
    phone: string;
    locale: 'en' | 'fr';
  }> = [
    { acct: DEMO_ACCOUNTS[0], email: 'direction@ecolanumht.org', phone: '+509 3475-0101', locale: 'en' },
    { acct: DEMO_ACCOUNTS[1], email: 'm.desir@ecolanumht.org', phone: '+509 3475-0202', locale: 'en' },
    { acct: DEMO_ACCOUNTS[2], email: 's.laurent@ecolanumht.org', phone: '+509 3475-0203', locale: 'en' },
    { acct: DEMO_ACCOUNTS[3], email: 'ecopay@ecolanumht.org', phone: '+509 3475-0301', locale: 'en' },
    { acct: DEMO_ACCOUNTS[4], email: 'marie.jean@example.ht', phone: '+509 3712-4410', locale: 'en' },
    { acct: DEMO_ACCOUNTS[5], email: 'jb.pierre@example.ht', phone: '+509 3712-4422', locale: 'en' },
    { acct: DEMO_ACCOUNTS[6], email: 'nadege.joseph@example.ht', phone: '+509 3712-4435', locale: 'en' },
    { acct: DEMO_ACCOUNTS[7], email: 'jr.toussaint@ecolanumht.org', phone: '+509 3475-0208', locale: 'en' },
    { acct: DEMO_ACCOUNTS[8], email: 'v.michel@ecolanumht.org', phone: '+509 3475-0209', locale: 'en' },
    { acct: DEMO_ACCOUNTS[9], email: 'w.noel@example.ht', phone: '+509 3712-4451', locale: 'en' },
    { acct: DEMO_ACCOUNTS[10], email: 'e.charles@example.ht', phone: '+509 3712-4464', locale: 'en' },
    { acct: DEMO_ACCOUNTS[11], email: 'r.moise@example.ht', phone: '+509 3712-4479', locale: 'en' },
  ];

  const memberHashes = await Promise.all(memberSpecs.map((m) => sha256Hex(m.acct.password)));
  const memberValuesSql = memberSpecs
    .map((_, i) => {
      const b = i * 8;
      return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5}, $${b + 6}, $${b + 7}, $${b + 8})`;
    })
    .join(', ');
  const memberParams = memberSpecs.flatMap((m, i) => [
    m.acct.user_id,
    memberHashes[i],
    m.acct.full_name,
    m.acct.role,
    m.acct.department,
    m.email,
    m.phone,
    m.locale,
  ]);
  await db.query(
    `INSERT INTO members (user_id, password_hash, full_name, role, department, email, phone, locale) VALUES ${memberValuesSql};`,
    memberParams
  );

  // 2. Four Classes across four teachers
  await db.exec(`
    INSERT INTO classes (name, grade_level, room_code, teacher_id) VALUES
      ('Grade 6A · Sciences', 'Middle School II', 'B-102', 2),
      ('Grade 12 · STEM', 'High School IV', 'S-204', 3),
      ('Grade 8B · Humanities', 'Middle School IV', 'B-108', 8),
      ('Grade 10 · Commerce', 'High School II', 'C-201', 9);
  `);

  // 3. Twelve Students (IDs 1..5 preserved for verification suite, IDs 6..12 expanded)
  await db.exec(`
    INSERT INTO students (
      full_name, student_code, class_id, parent_id, guardian_relation, emergency_note, enrollment_status, tuition_annual_htg
    ) VALUES
      ('Lucas Jean', 'ECL-2026-001', 1, 5, 'Mother', 'STEM Club Captain · Bus Route #1', 'active', 25000),
      ('Kensley Jean', 'ECL-2026-002', 2, 5, 'Mother', 'Chemistry Lab Lead · Merit Grant 20%', 'scholarship', 32000),
      ('Daphné Pierre', 'ECL-2026-003', 1, 6, 'Father', 'Asthma inhaler kept at infirmary', 'active', 25000),
      ('Samuel Joseph', 'ECL-2026-004', 1, 7, 'Mother', 'Bus Route #2 (North Wharf)', 'active', 25000),
      ('Roody Pierre', 'ECL-2026-005', 2, 6, 'Father', 'Robotics Team Lead · Honor Roll', 'scholarship', 32000),
      ('Fabiola Joseph', 'ECL-2026-006', 3, 7, 'Mother', 'Choir Lead · Library Aide', 'active', 27500),
      ('Mélodie Noël', 'ECL-2026-007', 1, 10, 'Father', 'Peanut allergy alert · Cafeteria Flag', 'active', 25000),
      ('Evens Noël', 'ECL-2026-008', 4, 10, 'Father', 'Junior Accounting Fellowship', 'scholarship', 29000),
      ('Stevenson Charles', 'ECL-2026-009', 3, 11, 'Mother', 'Morning Tutoring Mon/Wed', 'review', 27500),
      ('Naïka Charles', 'ECL-2026-010', 2, 11, 'Mother', 'Biology Olympiad Finalist', 'active', 32000),
      ('Woodeline Moïse', 'ECL-2026-011', 4, 12, 'Father', 'Debate Society · Bus Route #3', 'active', 29000),
      ('Carla Toussaint', 'ECL-2026-012', 3, 8, 'Father', 'Faculty child waiver · Track Team', 'scholarship', 27500);
  `);

  // 4. Channels (#ECCLESIA + #VIRTUALANUM + #ECOPAY)
  await db.exec(`
    INSERT INTO channels (slug, title_en, title_fr, category, min_role) VALUES
      ('general', 'Ecclesia General', 'Ecclesia Général', 'ecclesia', 'parent'),
      ('parents', 'Parents & Community', 'Parents & Communauté', 'ecclesia', 'parent'),
      ('youth', 'Youth & Clubs', 'Jeunesse & Clubs', 'ecclesia', 'parent'),
      ('academics', 'Academic Notices', 'Avis Académiques', 'virtualanum', 'parent'),
      ('student-thread', 'Parent–Teacher Direct', 'Messagerie Parents–Profs', 'virtualanum', 'parent'),
      ('finance', 'EcoPay Notices', 'Avis EcoPay', 'ecopay', 'parent');
  `);

  // 5. Attendance across multiple days (leaving Daphné Pierre #3 & several others unmarked today for live demo)
  await db.exec(`
    INSERT INTO attendance (student_id, att_date, status, note, updated_by) VALUES
      (1, CURRENT_DATE - 2, 'present', '', 2),
      (2, CURRENT_DATE - 2, 'present', '', 3),
      (3, CURRENT_DATE - 2, 'present', '', 2),
      (4, CURRENT_DATE - 2, 'present', '', 2),
      (5, CURRENT_DATE - 2, 'present', '', 3),
      (6, CURRENT_DATE - 2, 'late', 'Ferry arrival delay', 8),
      (7, CURRENT_DATE - 2, 'present', '', 2),
      (8, CURRENT_DATE - 2, 'present', '', 9),
      (9, CURRENT_DATE - 2, 'absent', 'Parent called ahead', 8),
      (10, CURRENT_DATE - 2, 'present', '', 3),
      (11, CURRENT_DATE - 2, 'present', '', 9),
      (12, CURRENT_DATE - 2, 'present', '', 8),

      (1, CURRENT_DATE - 1, 'present', '', 2),
      (2, CURRENT_DATE - 1, 'present', '', 3),
      (3, CURRENT_DATE - 1, 'late', 'Heavy rain on Route Nationale', 2),
      (4, CURRENT_DATE - 1, 'present', '', 2),
      (5, CURRENT_DATE - 1, 'absent', 'Medical note received', 3),
      (6, CURRENT_DATE - 1, 'present', '', 8),
      (7, CURRENT_DATE - 1, 'present', '', 2),
      (8, CURRENT_DATE - 1, 'late', 'Traffic detour near market', 9),
      (9, CURRENT_DATE - 1, 'present', '', 8),
      (10, CURRENT_DATE - 1, 'present', '', 3),
      (11, CURRENT_DATE - 1, 'present', '', 9),
      (12, CURRENT_DATE - 1, 'present', '', 8),

      (1, CURRENT_DATE, 'present', 'Arrived on time', 2),
      (2, CURRENT_DATE, 'present', 'Science lab prep 07:45', 3),
      (4, CURRENT_DATE, 'late', 'Bus delayed 15 min', 2),
      (5, CURRENT_DATE, 'present', 'Robotics homeroom', 3),
      (6, CURRENT_DATE, 'present', 'Choir rehearsal clear', 8),
      (8, CURRENT_DATE, 'present', 'In class before bell', 9),
      (10, CURRENT_DATE, 'present', 'Present', 3),
      (12, CURRENT_DATE, 'present', 'Present', 8);
  `);

  // 6. Twelve EcoPay Invoices & Seven Initial Verified Receipts
  await db.exec(`
    INSERT INTO ecopay_invoices (invoice_code, student_id, title, amount_due, amount_paid, currency, status, due_date) VALUES
      ('INV-2026-101', 1, 'Term 2 Tuition (Lucas Jean)', 8500, 8500, 'HTG', 'paid', CURRENT_DATE - 4),
      ('INV-2026-102', 2, 'STEM Lab & Exam Fees (Kensley Jean)', 6000, 2500, 'HTG', 'partial', CURRENT_DATE + 5),
      ('INV-2026-103', 3, 'Term 2 Tuition (Daphné Pierre)', 8500, 0, 'HTG', 'pending', CURRENT_DATE + 7),
      ('INV-2026-104', 4, 'Transport & Meal Plan (Samuel Joseph)', 4500, 0, 'HTG', 'pending', CURRENT_DATE + 10),
      ('INV-2026-105', 5, 'Term 2 Tuition (Roody Pierre)', 10500, 10500, 'HTG', 'paid', CURRENT_DATE - 3),
      ('INV-2026-106', 6, 'Term 2 Tuition (Fabiola Joseph)', 9000, 4500, 'HTG', 'partial', CURRENT_DATE + 4),
      ('INV-2026-107', 7, 'Term 2 Tuition (Mélodie Noël)', 8500, 8500, 'HTG', 'paid', CURRENT_DATE - 1),
      ('INV-2026-108', 8, 'Commerce Workshop & Books (Evens Noël)', 7200, 0, 'HTG', 'pending', CURRENT_DATE + 9),
      ('INV-2026-109', 9, 'Term 2 Tuition (Stevenson Charles)', 9000, 3000, 'HTG', 'partial', CURRENT_DATE + 2),
      ('INV-2026-110', 10, 'Biology Olympiad & Tuition (Naïka Charles)', 10500, 10500, 'HTG', 'paid', CURRENT_DATE - 5),
      ('INV-2026-111', 11, 'Term 2 Tuition + Bus (Woodeline Moïse)', 9800, 0, 'HTG', 'pending', CURRENT_DATE + 12),
      ('INV-2026-112', 12, 'Activity & Library Pass (Carla Toussaint)', 3500, 3500, 'HTG', 'paid', CURRENT_DATE - 2);
  `);

  const paymentSeeds = [
    { inv: 1, amt: 8500, method: 'MonCash', code: 'ECP-2026-0001' },
    { inv: 2, amt: 2500, method: 'NatCash', code: 'ECP-2026-0002' },
    { inv: 5, amt: 10500, method: 'Bank', code: 'ECP-2026-0003' },
    { inv: 6, amt: 4500, method: 'MonCash', code: 'ECP-2026-0004' },
    { inv: 7, amt: 8500, method: 'NatCash', code: 'ECP-2026-0005' },
    { inv: 9, amt: 3000, method: 'Cash', code: 'ECP-2026-0006' },
    { inv: 10, amt: 10500, method: 'Bank', code: 'ECP-2026-0007' },
  ];

  const hashes = await Promise.all(
    paymentSeeds.map((p) => sha256Hex(`${p.code}|${p.inv}|${p.amt}|${p.method}`))
  );
  const payValuesSql = paymentSeeds
    .map((_, i) => {
      const b = i * 5;
      return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, 4, $${b + 5})`;
    })
    .join(', ');
  await db.query(
    `INSERT INTO ecopay_payments (invoice_id, amount, method, receipt_code, recorded_by, payload_hash) VALUES ${payValuesSql};`,
    paymentSeeds.flatMap((p, i) => [p.inv, p.amt, p.method, p.code, hashes[i]])
  );

  // 7. Clean English Messages (#ECCLESIA broadcasts + #VIRTUALANUM 2-way threads + #ECOPAY receipts)
  await db.query(
    `INSERT INTO messages (channel_slug, student_id, sender_id, sender_role, msg_type, body, metadata_json, pinned, read_at) VALUES
      ('general', NULL, 1, 'director', 'announcement',
        'Welcome to Virtualanum Connect: all school attendance alerts, Ecclesia broadcasts, and EcoPay tuition receipts run on one verified PostgreSQL ledger.',
        '{"tag":"ECCLESIA"}', TRUE, NOW()),
      ('general', NULL, 1, 'director', 'announcement',
        'Campus calendar update: parent-teacher conference sign-ups open Friday at 8:00 AM for Grades 6 through 12.',
        '{"tag":"ECCLESIA"}', FALSE, NOW()),
      ('parents', NULL, 1, 'director', 'announcement',
        'Saturday Family Assembly begins at 9:00 AM in the Main Hall (Port-de-Paix campus). Term 2 progress folders will be distributed.',
        '{"tag":"ECCLESIA"}', TRUE, NULL),
      ('youth', NULL, 3, 'teacher', 'announcement',
        'Robotics & SQL Coding Lab starts Saturday at 2:00 PM — registration open for Grade 6A and Grade 12 STEM students.',
        '{"tag":"VIRTUALANUM"}', FALSE, NULL),
      ('academics', NULL, 8, 'teacher', 'announcement',
        'Humanities mid-term essay outlines are due next Wednesday via teacher check-in or parent dispatch.',
        '{"tag":"VIRTUALANUM"}', TRUE, NULL),
      ('finance', NULL, 4, 'treasurer', 'announcement',
        'EcoPay MonCash & NatCash payments automatically issue a tamper-evident QR receipt and update the student ledger.',
        '{"tag":"ECOPAY"}', TRUE, NULL),
      ('student-thread', 3, 2, 'teacher', 'text',
        'Reminder for Grade 6A: Mathematics quiz tomorrow at 8:00 AM. Bring compass and graph notebook.',
        '{}', FALSE, NOW()),
      ('student-thread', 4, 2, 'teacher', 'system_alert',
        'Attendance Alert: Samuel Joseph marked LATE today (Bus delayed 15 min).',
        '{"status":"late"}', FALSE, NULL),
      ('student-thread', 4, 7, 'parent', 'text',
        'Thank you Prof. Desir, Samuel arrived safely in class now.',
        '{}', FALSE, NOW()),
      ('student-thread', 1, 4, 'treasurer', 'ecopay_receipt',
        'EcoPay Receipt ECP-2026-0001 confirmed: 8,500 HTG via MonCash for Term 2 Tuition (Lucas Jean).',
        $1, FALSE, NOW()),
      ('student-thread', 6, 8, 'teacher', 'text',
        'Fabiola delivered an excellent presentation in Humanities seminar this morning.',
        '{}', FALSE, NOW()),
      ('student-thread', 9, 8, 'teacher', 'text',
        'Notice: Stevenson has morning tutoring scheduled Monday and Wednesday at 7:30 AM.',
        '{}', FALSE, NULL);`,
    [JSON.stringify({ receipt_code: 'ECP-2026-0001', amount: 8500, currency: 'HTG', method: 'MonCash', hash: hashes[0] })]
  );

  // 8. Cryptographic Genesis + Initial Audit Chain Links
  const seedEvents = [
    {
      actor_id: 1,
      actor_role: 'director',
      action: 'GENESIS_BOOT',
      table_name: 'members',
      record_pk: '1..12',
      payload_json: JSON.stringify({ school: 'Virtualanum Campus · Ecolanum', members: 12, classes: 4, students: 12 }),
    },
    {
      actor_id: 4,
      actor_role: 'treasurer',
      action: 'ECOPAY_PAYMENT_RECORDED',
      table_name: 'ecopay_payments',
      record_pk: 'ECP-2026-0001',
      payload_json: JSON.stringify({ invoice_id: 1, amount: 8500, currency: 'HTG', method: 'MonCash' }),
    },
    {
      actor_id: 4,
      actor_role: 'treasurer',
      action: 'ECOPAY_PAYMENT_RECORDED',
      table_name: 'ecopay_payments',
      record_pk: 'ECP-2026-0007',
      payload_json: JSON.stringify({ invoice_id: 10, amount: 10500, currency: 'HTG', method: 'Bank' }),
    },
    {
      actor_id: 2,
      actor_role: 'teacher',
      action: 'ATTENDANCE_MARKED',
      table_name: 'attendance',
      record_pk: 'student:4',
      payload_json: JSON.stringify({ student_id: 4, status: 'late', alerted: true }),
    },
  ];

  const auditRows: Array<{
    seq: number;
    actor_id: number;
    actor_role: string;
    action: string;
    table_name: string;
    record_pk: string;
    payload_json: string;
    prev_hash: string;
    entry_hash: string;
  }> = [];

  let prevHash = GENESIS_HASH;
  for (let i = 0; i < seedEvents.length; i++) {
    const seq = i + 1;
    const ev = seedEvents[i];
    const entryHash = await computeAuditEntryHash({
      seq,
      actor_id: ev.actor_id,
      actor_role: ev.actor_role,
      action: ev.action,
      table_name: ev.table_name,
      record_pk: ev.record_pk,
      payload_json: ev.payload_json,
      prev_hash: prevHash,
    });
    auditRows.push({ ...ev, seq, prev_hash: prevHash, entry_hash: entryHash });
    prevHash = entryHash;
  }

  const auditValuesSql = auditRows
    .map((_, i) => {
      const b = i * 9;
      return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5}, $${b + 6}, $${b + 7}, $${b + 8}, $${b + 9})`;
    })
    .join(', ');
  await db.query(
    `INSERT INTO audit_chain (seq, actor_id, actor_role, action, table_name, record_pk, payload_json, prev_hash, entry_hash)
     VALUES ${auditValuesSql};`,
    auditRows.flatMap((r) => [
      r.seq,
      r.actor_id,
      r.actor_role,
      r.action,
      r.table_name,
      r.record_pk,
      r.payload_json,
      r.prev_hash,
      r.entry_hash,
    ])
  );
}
