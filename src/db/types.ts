export type Role = 'director' | 'teacher' | 'parent' | 'treasurer';
export type Locale = 'en' | 'fr';
export type AttendanceStatus = 'present' | 'late' | 'absent';
export type MessageType = 'text' | 'system_alert' | 'ecopay_receipt' | 'announcement';
export type PaymentMethod = 'MonCash' | 'NatCash' | 'Cash' | 'Bank';

export interface Member {
  id: number;
  user_id: string;
  full_name: string;
  role: Role;
  department: string;
  email: string;
  phone: string;
  locale: Locale;
}

export interface DemoAccountCredential {
  user_id: string;
  password: string;
  full_name: string;
  role: Role;
  department: string;
}

export interface ClassRoom {
  id: number;
  name: string;
  grade_level: string;
  room_code: string;
  teacher_id: number;
  teacher_name?: string;
}

export interface StudentRow {
  id: number;
  full_name: string;
  student_code: string;
  class_id: number;
  class_name: string;
  grade_level: string;
  room_code: string;
  parent_id: number;
  parent_name: string;
  parent_phone: string;
  guardian_relation: string;
  emergency_note: string;
  enrollment_status: 'active' | 'scholarship' | 'review';
  tuition_annual_htg: number;
  today_status: AttendanceStatus | null;
  today_note: string;
}

export interface Channel {
  slug: string;
  title_en: string;
  title_fr: string;
  category: 'ecclesia' | 'virtualanum' | 'ecopay';
  min_role: string;
  unread_count?: number;
}

export interface MessageRow {
  id: number;
  channel_slug: string;
  student_id: number | null;
  student_name?: string | null;
  sender_id: number;
  sender_name: string;
  sender_role: Role;
  msg_type: MessageType;
  body: string;
  metadata_json: string;
  pinned: boolean;
  read_at: string | null;
  created_at: string;
}

export interface EcoPayInvoice {
  id: number;
  invoice_code: string;
  student_id: number;
  student_name: string;
  class_name: string;
  parent_id: number;
  parent_name: string;
  title: string;
  amount_due: number;
  amount_paid: number;
  currency: 'HTG' | 'USD';
  status: 'pending' | 'partial' | 'paid';
  due_date: string;
}

export interface EcoPayPayment {
  id: number;
  invoice_id: number;
  invoice_code: string;
  student_name: string;
  parent_name: string;
  invoice_title: string;
  amount: number;
  currency: 'HTG' | 'USD';
  method: PaymentMethod;
  receipt_code: string;
  recorded_by: number;
  recorded_by_name: string;
  payload_hash: string;
  paid_at: string;
}

export interface AuditEntry {
  seq: number;
  actor_id: number;
  actor_name?: string;
  actor_role: string;
  action: string;
  table_name: string;
  record_pk: string;
  payload_json: string;
  prev_hash: string;
  entry_hash: string;
  created_at: string;
}

export interface LedgerVerificationResult {
  valid: boolean;
  totalEntries: number;
  brokenAtSeq: number | null;
  reason: string;
}

export interface CheckResult {
  id: string;
  group: 'Schema & FK' | 'Transactions & Alerts' | 'Role Isolation' | 'EcoPay Ledger' | 'Audit & SQL';
  name: string;
  passed: boolean;
  detail: string;
}
