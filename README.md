# Virtualanum Connect

**Offline-first school & community communication portal powered by real in-browser PostgreSQL (`@electric-sql/pglite`), EcoPay QR receipts, SHA-256 credential authentication, and a hash-chained audit ledger.**

Built for **evensonarisnord (`HoustonHacks2026`)** — Themes: **Communication** & **Databases** (`#VIRTUALANUM #ECOLANUM #ECOPAY #ECCLESIA`).

- **Live Portal:** [virtualanum.vercel.app](https://virtualanum.vercel.app)
- **Demo Video:** [`artifacts/Virtualanum_Connect_Demo.mp4`](./artifacts/Virtualanum_Connect_Demo.mp4)

---

## What It Solves

School and community leaders need **fast, reliable communication** (attendance alerts, parent replies, community broadcasts, fee receipts) backed by a **real relational database** that works under intermittent connectivity without breaking when external cloud APIs or auth keys expire.

Virtualanum Connect unifies all four ecosystem pillars inside one zero-config web portal:

1. **Campus Overview Dashboard & Collapsible Slate Portal (`#VIRTUALANUM`)**
   * Live SQL summary KPIs (Enrolled Students, Active Teachers, Today's Attendance Roll Call, EcoPay Revenue), active class roster across **4 classes & 12 students**, global instant search across students/classes/invoices, unread notification bell, and recent cryptographic audit feed.
2. **SHA-256 User ID & Password Portal Login (`Security`)**
   * Real credential verification (`authenticateMember`) against SHA-256 hashes stored in PostgreSQL `members`, sealing every login in `audit_chain`, with one-click Fill/Login Demo Credentials across 12 accounts (Director, 4 Teachers, EcoPay Bursar, 6 Parents) and full role-scoped isolation.
3. **Split-Screen Live Communication (`#VIRTUALANUM` / `#ECCLESIA`)**
   * Side-by-side **Staff Desk ↔ Parent Inbox** view (plus live multi-tab synchronization via `BroadcastChannel`) backed by a shared PostgreSQL store in IndexedDB.
   * Pinned `#ECCLESIA` channels (`general`, `parents`, `youth`, `academics`, `finance`) and role-scoped 2-way parent–teacher student threads with mint/white bubbles, read receipts, and unread counters.
4. **Transactional Attendance Alerts (`#ECOLANUM`)**
   * Teachers tap **Present**, **Late**, or **Absent**. Inside a PostgreSQL `BEGIN ... COMMIT` transaction, `Late` or `Absent` automatically inserts a structured parent alert in the student's thread without duplicate spam on repeat clicks, and `Absent → Present` sends a clean correction.
5. **Database-Backed EcoPay Ledger & QR Receipts (`#ECOPAY`)**
   * Normalized `ecopay_invoices` (12 seeded) and `ecopay_payments` (7 seeded) supporting partial or full payments (`MonCash`, `NatCash`, `Bank`, `Cash`), overpayment rejection (`CHECK` constraints + transactional validation), automatic receipt delivery into the parent thread, and printable/copyable **QR-verified digital receipts**.
6. **Live PostgreSQL Console & 22-Check Audit Verification (`Databases`)**
   * Execute real `SELECT`, `JOIN`, `GROUP BY`, `FILTER`, `CTE`, and `EXPLAIN` queries inside embedded **PostgreSQL (PGlite WASM)** with a read-only sandbox guard.
   * Every mutation appends a SHA-256 hash-linked entry (`prev_hash → entry_hash`) in `audit_chain`, verified via **Verify Ledger Integrity**, **Simulate Tamper Test** (immediate 1-byte tamper detection), JSON/CSV export, and **22 automated PostgreSQL checks**.
   * Clean **English / French (`EN` / `FR`)** toggle and **Light / Dark** themes.

---

## Database Schema (9 Normalized Tables + 1 View)

- `members` — directory, SHA-256 credential hashes (`user_id`, `password_hash`), and roles (`director`, `teacher`, `parent`, `treasurer`)
- `classes` — 4 classes (`Grade 6A · Sciences`, `Grade 12 · STEM`, `Grade 8B · Humanities`, `Grade 10 · Commerce`) assigned to teachers
- `students` — 12 students linked to `classes` and `members` (parents) with guardian relations, room codes, emergency notes, and scholarship tags
- `attendance` — `UNIQUE(student_id, att_date)` with `CHECK (status IN ('present','late','absent'))`
- `channels` — `#ECCLESIA`, `#VIRTUALANUM`, and `#ECOPAY` channels
- `messages` — threaded messages, pinned broadcasts, system alerts, and EcoPay receipts
- `ecopay_invoices` — invoice balances (`CHECK (amount_paid >= 0 AND amount_paid <= amount_due)`)
- `ecopay_payments` — payment records with unique `receipt_code` and `payload_hash`
- `audit_chain` — sequential SHA-256 hash-chained ledger (`GENESIS_BOOT`, `ATTENDANCE_MARKED`, `ECOPAY_PAYMENT_RECORDED`, `MEMBER_LOGIN`, etc.)
- `v_student_ledger` — relational join view aggregating student, class, room, teacher, parent, billed, paid, and balance

---

## Local Setup & Tests

```bash
npm install
npm test        # Runs 22 PostgreSQL (PGlite) schema, transaction, auth, role-isolation, EcoPay, and hash-chain checks
npm run build   # Type-checks and builds the static production bundle (dist/)
npm run dev     # Starts local dev server
```
