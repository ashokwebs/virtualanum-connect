import type { PGlite } from '@electric-sql/pglite';
import { computeAuditEntryHash, GENESIS_HASH, sha256Hex } from './crypto.js';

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

  // 1. Members (IDs 1..7 deterministic)
  await db.exec(`
    INSERT INTO members (full_name, role, email, phone, locale) VALUES
      ('Dr. Lucner Valcin', 'director', 'direction@ecolanumht.org', '+509 3475-0101', 'fr'),
      ('Prof. Marc-Antoine Désir', 'teacher', 'm.desir@ecolanumht.org', '+509 3475-0202', 'fr'),
      ('Prof. Sophia Laurent', 'teacher', 's.laurent@ecolanumht.org', '+509 3475-0203', 'en'),
      ('Chantal François', 'treasurer', 'ecopay@ecolanumht.org', '+509 3475-0301', 'fr'),
      ('Marie-Claire Jean', 'parent', 'marie.jean@example.ht', '+509 3712-4410', 'fr'),
      ('Jean-Baptiste Pierre', 'parent', 'jb.pierre@example.ht', '+509 3712-4422', 'fr'),
      ('Nadège Joseph', 'parent', 'nadege.joseph@example.ht', '+509 3712-4435', 'en');
  `);

  // 2. Classes
  await db.exec(`
    INSERT INTO classes (name, grade_level, teacher_id) VALUES
      ('6ème Année A', 'Fondamental II', 2),
      ('Terminale Sciences', 'Secondaire IV', 3);
  `);

  // 3. Students
  await db.exec(`
    INSERT INTO students (full_name, student_code, class_id, parent_id, tuition_annual_htg) VALUES
      ('Lucas Jean', 'ECL-2026-001', 1, 5, 25000),
      ('Kensley Jean', 'ECL-2026-002', 2, 5, 32000),
      ('Daphné Pierre', 'ECL-2026-003', 1, 6, 25000),
      ('Samuel Joseph', 'ECL-2026-004', 1, 7, 25000),
      ('Roody Pierre', 'ECL-2026-005', 2, 6, 32000);
  `);

  // 4. Channels (#ECCLESIA + #VIRTUALANUM + #ECOPAY)
  await db.exec(`
    INSERT INTO channels (slug, title_en, title_fr, category, min_role) VALUES
      ('general', 'Ecclesia General', 'Ecclesia Général', 'ecclesia', 'parent'),
      ('parents', 'Parents & Community', 'Parents & Communauté', 'ecclesia', 'parent'),
      ('youth', 'Youth & Clubs', 'Jeunesse & Clubs', 'ecclesia', 'parent'),
      ('student-thread', 'Parent–Teacher Direct', 'Messagerie Parents–Profs', 'virtualanum', 'parent'),
      ('finance', 'EcoPay Notices', 'Avis EcoPay', 'ecopay', 'parent');
  `);

  // 5. Attendance (yesterday + initial today for 2 students, leaving others ready for live demo)
  await db.exec(`
    INSERT INTO attendance (student_id, att_date, status, note, updated_by) VALUES
      (1, CURRENT_DATE - 1, 'present', '', 2),
      (2, CURRENT_DATE - 1, 'present', '', 3),
      (3, CURRENT_DATE - 1, 'late', 'Pluie / Heavy rain on Route Nationale', 2),
      (4, CURRENT_DATE - 1, 'present', '', 2),
      (5, CURRENT_DATE - 1, 'absent', 'Medical note received', 3),
      (1, CURRENT_DATE, 'present', 'Arrived on time', 2),
      (4, CURRENT_DATE, 'late', 'Bus delayed 15 min', 2);
  `);

  // 6. EcoPay Invoices & Initial Payments
  await db.exec(`
    INSERT INTO ecopay_invoices (invoice_code, student_id, title, amount_due, amount_paid, currency, status, due_date) VALUES
      ('INV-2026-101', 1, 'Trimestre 2 — Scolarité / Tuition (Lucas Jean)', 8500, 8500, 'HTG', 'paid', CURRENT_DATE - 2),
      ('INV-2026-102', 2, 'Laboratoire & Examens (Kensley Jean)', 6000, 2500, 'HTG', 'partial', CURRENT_DATE + 5),
      ('INV-2026-103', 3, 'Trimestre 2 — Scolarité / Tuition (Daphné Pierre)', 8500, 0, 'HTG', 'pending', CURRENT_DATE + 7),
      ('INV-2026-104', 4, 'Transport & Cantine (Samuel Joseph)', 4500, 0, 'HTG', 'pending', CURRENT_DATE + 10),
      ('INV-2026-105', 5, 'Trimestre 2 — Scolarité / Tuition (Roody Pierre)', 10500, 10500, 'HTG', 'paid', CURRENT_DATE - 1);
  `);

  const p1Hash = await sha256Hex('ECP-2026-0001|1|8500|MonCash');
  const p2Hash = await sha256Hex('ECP-2026-0002|2|2500|NatCash');
  const p3Hash = await sha256Hex('ECP-2026-0003|5|10500|Bank');

  await db.query(
    `INSERT INTO ecopay_payments (invoice_id, amount, method, receipt_code, recorded_by, payload_hash) VALUES
      (1, 8500, 'MonCash', 'ECP-2026-0001', 4, $1),
      (2, 2500, 'NatCash', 'ECP-2026-0002', 4, $2),
      (5, 10500, 'Bank', 'ECP-2026-0003', 4, $3);`,
    [p1Hash, p2Hash, p3Hash]
  );

  // 7. Messages (#ECCLESIA broadcasts + #VIRTUALANUM 2-way threads + #ECOPAY receipts)
  await db.query(
    `INSERT INTO messages (channel_slug, student_id, sender_id, sender_role, msg_type, body, metadata_json, pinned, read_at) VALUES
      ('general', NULL, 1, 'director', 'announcement',
        'Bienvenue sur Virtualanum Connect / Welcome to Virtualanum Connect: all school attendance alerts, Ecclesia announcements, and EcoPay receipts are backed by a live PostgreSQL ledger.',
        '{"tag":"ECCLESIA"}', TRUE, NOW()),
      ('parents', NULL, 1, 'director', 'announcement',
        'Réunion des parents ce samedi à 9h00 à Port-de-Paix (salle polyvalente). / Parent assembly this Saturday at 9:00 AM.',
        '{"tag":"ECCLESIA"}', TRUE, NULL),
      ('youth', NULL, 3, 'teacher', 'announcement',
        'Atelier Robotique & SQL Samedi 14h00 — inscriptions ouvertes pour Terminale et 6ème Année.',
        '{"tag":"VIRTUALANUM"}', FALSE, NULL),
      ('finance', NULL, 4, 'treasurer', 'announcement',
        'EcoPay MonCash & NatCash: every payment issues an instant cryptographic QR receipt stored in the database.',
        '{"tag":"ECOPAY"}', TRUE, NULL),
      ('student-thread', 3, 2, 'teacher', 'text',
        'Rappel 6ème Année A : contrôle de mathématiques demain à 8h00. / Math quiz tomorrow at 8:00 AM.',
        '{}', FALSE, NOW()),
      ('student-thread', 4, 2, 'teacher', 'system_alert',
        'Alerte présence / Attendance alert: Samuel Joseph marqué EN RETARD (Bus delayed 15 min).',
        '{"status":"late"}', FALSE, NULL),
      ('student-thread', 4, 7, 'parent', 'text',
        'Merci Professeur Désir, Samuel est bien arrivé en classe maintenant.',
        '{}', FALSE, NOW()),
      ('student-thread', 1, 4, 'treasurer', 'ecopay_receipt',
        'Reçu EcoPay ECP-2026-0001 confirmé: 8 500 HTG (MonCash) pour Trimestre 2 — Scolarité.',
        $1, FALSE, NOW());`,
    [JSON.stringify({ receipt_code: 'ECP-2026-0001', amount: 8500, currency: 'HTG', method: 'MonCash', hash: p1Hash })]
  );

  // 8. Cryptographic Genesis + Initial Audit Chain Links
  const seedEvents = [
    {
      actor_id: 1,
      actor_role: 'director',
      action: 'GENESIS_BOOT',
      table_name: 'members',
      record_pk: '1..7',
      payload_json: JSON.stringify({ school: 'Ecolanum / Virtualanum Port-de-Paix', members: 7, students: 5 }),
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
      actor_id: 2,
      actor_role: 'teacher',
      action: 'ATTENDANCE_MARKED',
      table_name: 'attendance',
      record_pk: 'student:4',
      payload_json: JSON.stringify({ student_id: 4, status: 'late', alerted: true }),
    },
  ];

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
    await db.query(
      `INSERT INTO audit_chain (seq, actor_id, actor_role, action, table_name, record_pk, payload_json, prev_hash, entry_hash)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9);`,
      [seq, ev.actor_id, ev.actor_role, ev.action, ev.table_name, ev.record_pk, ev.payload_json, prevHash, entryHash]
    );
    prevHash = entryHash;
  }
}
