# Virtualanum Connect — Devpost Submission Draft

## Project Name
`Virtualanum Connect`

## Elevator Pitch (200 chars max)
Offline-first school & community communication powered by real in-browser PostgreSQL (`PGlite`), EcoPay QR receipts, and a SHA-256 hash-chained audit ledger (`#VIRTUALANUM #ECOLANUM #ECOPAY #ECCLESIA`).

## Live Demo URL
https://virtualanum-connect.vercel.app

## Source Code Repository
https://github.com/ashokwebs/virtualanum-connect *(Currently private during review — make public before submitting on Devpost)*

## Built With
`postgresql`, `pglite`, `typescript`, `react`, `vite`, `web-crypto-api`, `broadcastchannel`, `qrcode`, `indexeddb`

---

## Inspiration
School and community platforms in bandwidth-constrained environments need **real-time communication** (attendance alerts, parent replies, community broadcasts, payment receipts) backed by a **real relational database**—without breaking when external cloud APIs or auth keys expire. Inspired by the `#VIRTUALANUM`, `#ECOLANUM`, `#ECOPAY`, and `#ECCLESIA` ecosystem, **Virtualanum Connect** puts a genuine **PostgreSQL** engine directly inside the browser with IndexedDB persistence, bilingual **English / French** support, and verifiable cryptographic audit trails.

## What It Does
1. **Split-Screen Live Communication (`#VIRTUALANUM` / `#ECCLESIA`)**:
   - View **Staff Desk** and **Parent Inbox** side-by-side against the same live PostgreSQL store (and across multiple browser tabs via `BroadcastChannel`).
   - Pinned `#ECCLESIA` broadcasts (`general`, `parents`, `youth`, `finance`) and role-scoped 2-way parent–teacher threads with unread counts and read receipts.
2. **Transactional Attendance Alerts (`#ECOLANUM`)**:
   - Teachers mark **Present**, **Late**, or **Absent**. Inside a PostgreSQL `BEGIN ... COMMIT` transaction, `Late` or `Absent` atomically inserts a parent alert without duplicates on repeat clicks, and `Absent → Present` sends a clean correction.
3. **Database-Backed EcoPay Ledger & QR Receipts (`#ECOPAY`)**:
   - Normalized `ecopay_invoices` and `ecopay_payments` tables with `CHECK` constraints blocking negative or excess payments.
   - Recording a payment (`MonCash`, `NatCash`, `Bank`, `Cash`) updates the SQL balance, posts a verified receipt card to the parent thread, and generates a printable/copyable **QR-verified digital receipt**.
4. **Live PostgreSQL Console (`Databases`)**:
   - Execute real `SELECT`, `JOIN`, `GROUP BY`, `FILTER`, `CTE`, and `EXPLAIN` queries over 9 normalized tables + `v_student_ledger` view, with 1-click analytical presets and a read-only sandbox guard.
5. **SHA-256 Hash-Chained Audit Ledger & 20 Self-Checks**:
   - Every mutation appends a SHA-256 hash-linked entry (`prev_hash → entry_hash`) in `audit_chain`.
   - Includes **Verify Ledger Integrity**, **Simulate Tamper Test** (proving immediate 1-byte tamper detection), JSON/CSV export, and **20 automated PostgreSQL checks** verified both in-browser and via `npm test`.

## How We Built It
- **Database Engine:** `@electric-sql/pglite` (PostgreSQL WASM) persisted to browser IndexedDB (`idb://virtualanum-connect-v1`) with strict foreign keys, `CHECK` constraints, `UNIQUE(student_id, att_date)`, and relational views.
- **Cryptography:** Standard Web Crypto API (`crypto.subtle.digest('SHA-256')`) chaining every mutation in `audit_chain` and hashing EcoPay receipt payloads.
- **Real-Time Sync & UI:** React + TypeScript + Vite + `BroadcastChannel` + `qrcode` + responsive EN/FR Light/Dark design system.

## Verification
- **CLI Suite (`npm test`):** `20/20` checks pass against PGlite (`DB-01`..`DB-04` schema/FKs, `TX-05`..`TX-09` transactions/idempotency, `SEC-10`..`SEC-13` role isolation, `PAY-14`..`PAY-16` EcoPay ledger, `AUD-17`..`AUD-20` SQL joins & SHA-256 tamper detection).
- **Live Browser QA:** Verified on `https://virtualanum-connect.vercel.app` with Playwright Chromium across Desktop (`1280×720` / `1440×900`) and Mobile (`390×844`) with 0 console/page errors.
