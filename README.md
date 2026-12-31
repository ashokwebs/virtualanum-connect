# Virtualanum Connect

**Offline-first school & community communication powered by real in-browser PostgreSQL (`@electric-sql/pglite`), EcoPay QR receipts, and a SHA-256 hash-chained audit ledger.**

Built for **evensonarisnord (`HoustonHacks2026`)** — Themes: **Communication** & **Databases** (`#VIRTUALANUM #ECOLANUM #ECOPAY #ECCLESIA`).

---

## What It Solves

School and community leaders need **fast, reliable communication** (attendance alerts, parent replies, community broadcasts, fee receipts) backed by a **real relational database** that works even under intermittent connectivity and without fragile external API keys.

Virtualanum Connect unifies all four ecosystem pillars inside one zero-config web workbench:

1. **Split-Screen Live Communication (`#VIRTUALANUM` / `#ECCLESIA`)**
   * Side-by-side **Staff Desk ↔ Parent Inbox** view (plus live multi-tab synchronization via `BroadcastChannel`) backed by a shared PostgreSQL store in IndexedDB.
   * Pinned `#ECCLESIA` community channels (`general`, `parents`, `youth`, `finance`) and role-scoped 2-way parent–teacher student threads with read receipts and unread counters.
2. **Transactional Attendance Alerts (`#ECOLANUM`)**
   * Teachers tap **Present**, **Late**, or **Absent** once. Inside a PostgreSQL `BEGIN ... COMMIT` transaction, `Late` or `Absent` automatically inserts a structured parent alert in the student's thread.
   * Idempotent: tapping the same status twice never sends duplicate alerts; correcting `Absent → Present` dispatches a clean correction message.
3. **Database-Backed EcoPay Ledger & QR Receipts (`#ECOPAY`)**
   * Real relational `ecopay_invoices` and `ecopay_payments` tables supporting partial or full payments (`MonCash`, `NatCash`, `Bank`, `Cash`), overpayment rejection (`CHECK` + transactional validation), automatic receipt delivery into the parent's message thread, and printable/copyable **QR-verified digital receipts**.
4. **Live PostgreSQL Workbench (`Databases`)**
   * Embedded **PostgreSQL (PGlite WASM)** running directly in the browser — execute real `SELECT`, `JOIN`, `GROUP BY`, `FILTER`, `CTE`, and `EXPLAIN` queries with a read-only sandbox guard and live table/row-count inspection.
5. **Cryptographic SHA-256 Audit Chain & 20-Check Self-Verification**
   * Every mutation appends a SHA-256 hash-linked record (`prev_hash → entry_hash`) in `audit_chain`.
   * Includes **Verify Ledger Integrity**, **Simulate Tamper Test** (proving immediate 1-byte tamper detection), JSON/CSV export, and **20 automated PostgreSQL checks** runnable in-browser and via `npm test`.
   * Instant **English / French (`EN` / `FR`)** toggle and **Light / Dark** themes.

---

## Database Schema (9 Normalized Tables + 1 View)

- `members` — directory & roles (`director`, `teacher`, `parent`, `treasurer`)
- `classes` — classes assigned to teachers
- `students` — linked to `classes` and `members` (parents)
- `attendance` — `UNIQUE(student_id, att_date)` with `CHECK (status IN ('present','late','absent'))`
- `channels` — `#ECCLESIA`, `#VIRTUALANUM`, and `#ECOPAY` channels
- `messages` — threaded messages, pinned broadcasts, system alerts, and EcoPay receipts
- `ecopay_invoices` — invoice balances (`CHECK (amount_paid >= 0 AND amount_paid <= amount_due)`)
- `ecopay_payments` — payment records with unique `receipt_code` and `payload_hash`
- `audit_chain` — sequential SHA-256 hash-chained ledger
- `v_student_ledger` — relational join view aggregating student, class, teacher, parent, billed, paid, and balance

---

## Local Setup & Tests

```bash
npm install
npm test        # Runs 20 PostgreSQL (PGlite) schema, transaction, role-isolation, EcoPay, and hash-chain checks
npm run build   # Type-checks and builds the static production bundle (dist/)
npm run dev     # Starts local dev server
```
