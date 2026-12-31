export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS members (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('director', 'teacher', 'parent', 'treasurer')),
  department TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL,
  locale TEXT NOT NULL DEFAULT 'en' CHECK (locale IN ('en', 'fr')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS classes (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  grade_level TEXT NOT NULL,
  room_code TEXT NOT NULL DEFAULT '',
  teacher_id INTEGER NOT NULL REFERENCES members(id)
);

CREATE TABLE IF NOT EXISTS students (
  id SERIAL PRIMARY KEY,
  full_name TEXT NOT NULL,
  student_code TEXT NOT NULL UNIQUE,
  class_id INTEGER NOT NULL REFERENCES classes(id),
  parent_id INTEGER NOT NULL REFERENCES members(id),
  guardian_relation TEXT NOT NULL DEFAULT 'Parent',
  emergency_note TEXT NOT NULL DEFAULT '',
  enrollment_status TEXT NOT NULL DEFAULT 'active' CHECK (enrollment_status IN ('active', 'scholarship', 'review')),
  tuition_annual_htg INTEGER NOT NULL CHECK (tuition_annual_htg >= 0)
);

CREATE TABLE IF NOT EXISTS attendance (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  att_date DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('present', 'late', 'absent')),
  note TEXT NOT NULL DEFAULT '',
  updated_by INTEGER NOT NULL REFERENCES members(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, att_date)
);

CREATE TABLE IF NOT EXISTS channels (
  slug TEXT PRIMARY KEY,
  title_en TEXT NOT NULL,
  title_fr TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('ecclesia', 'virtualanum', 'ecopay')),
  min_role TEXT NOT NULL DEFAULT 'parent'
);

CREATE TABLE IF NOT EXISTS messages (
  id SERIAL PRIMARY KEY,
  channel_slug TEXT NOT NULL REFERENCES channels(slug),
  student_id INTEGER REFERENCES students(id) ON DELETE CASCADE,
  sender_id INTEGER NOT NULL REFERENCES members(id),
  sender_role TEXT NOT NULL,
  msg_type TEXT NOT NULL CHECK (msg_type IN ('text', 'system_alert', 'ecopay_receipt', 'announcement')),
  body TEXT NOT NULL CHECK (char_length(trim(body)) >= 1),
  metadata_json TEXT NOT NULL DEFAULT '{}',
  pinned BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ecopay_invoices (
  id SERIAL PRIMARY KEY,
  invoice_code TEXT NOT NULL UNIQUE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  amount_due INTEGER NOT NULL CHECK (amount_due > 0),
  amount_paid INTEGER NOT NULL DEFAULT 0 CHECK (amount_paid >= 0 AND amount_paid <= amount_due),
  currency TEXT NOT NULL DEFAULT 'HTG' CHECK (currency IN ('HTG', 'USD')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'partial', 'paid')),
  due_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ecopay_payments (
  id SERIAL PRIMARY KEY,
  invoice_id INTEGER NOT NULL REFERENCES ecopay_invoices(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL CHECK (amount > 0),
  method TEXT NOT NULL CHECK (method IN ('MonCash', 'NatCash', 'Cash', 'Bank')),
  receipt_code TEXT NOT NULL UNIQUE,
  recorded_by INTEGER NOT NULL REFERENCES members(id),
  payload_hash TEXT NOT NULL,
  paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_chain (
  seq INTEGER PRIMARY KEY,
  actor_id INTEGER NOT NULL REFERENCES members(id),
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  table_name TEXT NOT NULL,
  record_pk TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  prev_hash TEXT NOT NULL,
  entry_hash TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_students_class ON students(class_id);
CREATE INDEX IF NOT EXISTS idx_students_parent ON students(parent_id);
CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance(att_date, student_id);
CREATE INDEX IF NOT EXISTS idx_messages_student ON messages(student_id, id);
CREATE INDEX IF NOT EXISTS idx_messages_channel ON messages(channel_slug, id);
CREATE INDEX IF NOT EXISTS idx_invoices_student ON ecopay_invoices(student_id);

CREATE OR REPLACE VIEW v_student_ledger AS
SELECT
  s.id AS student_id,
  s.student_code,
  s.full_name AS student_name,
  c.name AS class_name,
  c.grade_level,
  c.room_code,
  t.full_name AS teacher_name,
  p.full_name AS parent_name,
  p.phone AS parent_phone,
  s.guardian_relation,
  s.emergency_note,
  s.enrollment_status,
  COALESCE(SUM(i.amount_due), 0) AS total_billed,
  COALESCE(SUM(i.amount_paid), 0) AS total_paid,
  COALESCE(SUM(i.amount_due - i.amount_paid), 0) AS balance_due
FROM students s
JOIN classes c ON c.id = s.class_id
JOIN members t ON t.id = c.teacher_id
JOIN members p ON p.id = s.parent_id
LEFT JOIN ecopay_invoices i ON i.student_id = s.id
GROUP BY s.id, s.student_code, s.full_name, c.name, c.grade_level, c.room_code, t.full_name, p.full_name, p.phone, s.guardian_relation, s.emergency_note, s.enrollment_status;
`;
