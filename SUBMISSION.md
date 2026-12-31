# Virtualanum Connect — Devpost Submission

## Project Name
`Virtualanum Connect`

## Elevator Pitch (200 chars max)
Offline-first school & community communication portal powered by real in-browser PostgreSQL, EcoPay QR receipts, SHA-256 logins, and a hash-chained audit ledger.

## Live Demo URL
https://virtualanum.vercel.app

## Source Code Repository
https://github.com/ashokwebs/virtualanum-connect

## Built With
`postgresql`, `pglite`, `typescript`, `react`, `vite`, `web-crypto-api`, `broadcastchannel`, `qrcode`, `indexeddb`

---

## Inspiration
School and community platforms in bandwidth-constrained environments need **real-time communication** (attendance alerts, parent replies, community broadcasts, tuition receipts) backed by a **real relational database**—without breaking when external cloud APIs or auth keys expire. Inspired by the `#VIRTUALANUM`, `#ECOLANUM`, `#ECOPAY`, and `#ECCLESIA` ecosystem, **Virtualanum Connect** puts a genuine **PostgreSQL** engine directly inside the browser with IndexedDB persistence, User ID/password authentication, bilingual **English / French** support, and verifiable cryptographic audit trails.

## What It Does
1. **Campus Overview Dashboard & Collapsible Slate Portal (`#VIRTUALANUM`)**:
   - View live SQL KPIs (12 students, 4 classes, 4 teachers, attendance roll call, EcoPay collections), active class roster summary, global quick search, unread notification bell, and recent audit activity.
2. **SHA-256 User ID & Password Portal Login**:
   - Sign in with real credentials (`t.desir`, `t.laurent`, `t.toussaint`, `t.michel`, `dir.valcin`, `eco.francois`, or parent accounts) verified against `SHA-256` hashes stored in PostgreSQL `members`, sealing every login into `audit_chain`. Includes a lock screen option and strict role isolation so teachers only manage their own classes and parents only see their own children.
3. **Split-Screen Live Communication (`#VIRTUALANUM` / `#ECCLESIA`)**:
   - Side-by-side **Staff Desk ↔ Parent Inbox** against the same live PostgreSQL database (and synced across multiple browser tabs via `BroadcastChannel`), plus pinned `#ECCLESIA` channels and 2-way parent–teacher threads with read receipts.
4. **Transactional Attendance Alerts (`#ECOLANUM`)**:
   - One-tap **Present**, **Late**, or **Absent** inside a PostgreSQL `BEGIN ... COMMIT` transaction atomically dispatches a parent alert without duplicates on repeat clicks, and updates cleanly on corrections (`Absent → Present`).
5. **Database-Backed EcoPay Ledger & QR Receipts (`#ECOPAY`)**:
   - Normalized `ecopay_invoices` (12 seeded) and `ecopay_payments` tables with `CHECK` constraints blocking negative or excess payments. Recording a payment (`MonCash`, `NatCash`, `Bank`, `Cash`) updates the SQL balance, notifies the parent thread, and issues a printable/copyable **QR-verified digital receipt**.
6. **Live PostgreSQL Console & 22-Check Audit Verification (`Databases`)**:
   - Run real `SELECT`, `JOIN`, `GROUP BY`, `FILTER`, `CTE`, and `EXPLAIN` queries over 9 normalized tables + `v_student_ledger` view, verify the SHA-256 hash chain from genesis, run a **1-byte Tamper Simulation**, export JSON/CSV snapshots, and execute **22 automated PostgreSQL verification checks**.

## How We Built It
- **Database Engine:** `@electric-sql/pglite` (PostgreSQL WASM) persisted in IndexedDB (`idb://virtualanum-connect-v2`) with foreign keys, `CHECK` constraints, `UNIQUE(student_id, att_date)`, and relational views.
- **Cryptography:** Web Crypto API (`crypto.subtle.digest('SHA-256')`) chaining every mutation in `audit_chain`, hashing EcoPay receipts, and verifying User ID passcodes.
- **Frontend & Sync:** React + TypeScript + Vite + `BroadcastChannel` + `qrcode` + clean EN/FR Light/Dark collapsible portal UI.

## Verification
- **CLI Suite (`npm test`):** `22/22` PostgreSQL verification checks pass (`DB-01`..`DB-04` schema/FKs, `TX-05`..`TX-09` transactions/idempotency, `SEC-10`..`SEC-13` role isolation, `PAY-14`..`PAY-16` EcoPay ledger, `AUD-17`..`AUD-22` SQL joins, SHA-256 logins, & 1-byte tamper detection).
- **Playwright QA:** Verified on `http://127.0.0.1:4174/` and deployed at `https://virtualanum.vercel.app` with 0 console/page errors across Desktop (`1440×900`) and Mobile (`390×844`).
