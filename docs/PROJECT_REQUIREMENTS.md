# PROJECT_REQUIREMENTS.md

**Project:** PharmaDesk — Pharmacy Inventory & POS (portfolio project)
**Status:** Draft v1 — awaiting approval

## 1. Confirmed decisions (from you) and assumptions (from me)

| # | Topic | Decision | Source |
|---|---|---|---|
| 1 | Scope | One pharmacy; every business table carries `pharmacy_id` so multi-branch is possible later | You |
| 2 | Purpose | Portfolio / showcase | You |
| 3 | Roles | Admin, Manager, Cashier | You |
| 4 | Medicine data | Manual entry + Excel import | You |
| 5 | Barcode | Phone/laptop camera scanning (no hardware) | You |
| 6 | Payments | Method is only *recorded* (Cash, bKash, Nagad, Card). No live gateway | You |
| 7 | Customers | Not in MVP | You |
| 8 | Alerts | Dashboard only. No email/SMS | You |
| 9 | Budget | Zero. Free tiers only | You |
| 10 | Tech stack | My choice (see SYSTEM_ARCHITECTURE.md) | You delegated |
| A1 | Offline mode | Not in MVP | Assumption |
| A2 | Printing | Browser print of an invoice page (works with A4 and most thermal printers). No special printer drivers | Assumption |
| A3 | UI language | English UI now; text kept in one place so Bangla can be added later | Assumption |
| A4 | Devices | Desktop-first, usable on tablet/phone (barcode scanning needs phone) | Assumption |
| A5 | VAT | One configurable percentage (default 0%) | Assumption |
| A6 | Controlled drugs | Not tracked specially in MVP; a flag field exists for later | Assumption |
| A7 | Data migration | Only via Excel import of medicines/opening stock | Assumption |
| A8 | Selling unit | Pieces only in MVP. `pack_size` is stored for display/reports | Assumption |
| A9 | Returns | Whole-sale **void** by Manager/Admin in MVP. Partial returns are Phase 2 | Assumption |
| A10 | Demo data | Seed script with fake data so recruiters can try it instantly | Assumption |

Please challenge any assumption (A1–A10) you disagree with.

## 2. Project goals

1. Show a realistic, correct, secure business application — not just CRUD.
2. Solve the two real pharmacy problems: **expired stock** and **stock mismatch**.
3. Be deployable and demo-able for free, with a public live link.
4. Keep the code small enough to finish and maintain alone.

**Out of scope (MVP):** customer accounts, loyalty, online ordering, prescriptions, SMS/email, live payment gateways, multi-branch UI, offline mode, partial returns, accounting/ledger.

## 3. Target users

| User | Needs |
|---|---|
| **Cashier** | Sell fast: search/scan, cart, pay, print. Nothing else |
| **Manager** | Receive stock, fix stock, void sales, see expiry and low-stock, run reports |
| **Admin** | Everything above + manage users, settings, import data |
| **Recruiter (viewer)** | Open a demo account, understand the product in 5 minutes |

## 4. Core features

1. Authentication and role-based access
2. Medicine catalog (CRUD, categories, barcode, reorder level, Excel import)
3. Batch-based stock (batch no., expiry, prices, quantity)
4. Purchasing / stock-in from suppliers
5. POS with FEFO (first-expire-first-out) stock deduction
6. Expiry and low-stock dashboard
7. Sales history, invoice print, void sale
8. Stock adjustment and expired-stock write-off (with reason)
9. Reports with CSV export
10. Audit log

## 5. Functional requirements

**FR-AUTH**
- FR-1 Users log in with email + password; sessions expire after inactivity/12h.
- FR-2 Admin creates/deactivates users and assigns a role.
- FR-3 Every API action is checked against the user's role on the server.

**FR-CATALOG**
- FR-4 Create/edit/deactivate medicines: brand name, generic name, manufacturer, category, strength, dosage form, barcode, pack size, reorder level.
- FR-5 Search by brand, generic, or barcode (partial match, fast).
- FR-6 Import medicines from `.xlsx`: upload → validation preview (errors per row) → confirm. Duplicates (same barcode, or same brand+strength+form) are reported, never silently overwritten.
- FR-7 Medicines with history are deactivated, never deleted.

**FR-STOCK**
- FR-8 Stock lives in **batches**: batch number, expiry date, purchase price, sale price, quantity.
- FR-9 Every quantity change creates an immutable **stock movement** record (type, quantity, reason, user, time).
- FR-10 Total stock of a medicine = sum of its non-expired batch quantities.
- FR-11 Manager can adjust a batch (damage, count correction) and write off expired batches; a reason is mandatory.

**FR-PURCHASE**
- FR-12 Create a purchase from a supplier with one or more batch lines; stock increases on save.
- FR-13 Track supplier paid/due amount per purchase (simple, no ledger).

**FR-POS**
- FR-14 Cashier finds a medicine by name or camera scan and adds it to a cart.
- FR-15 System auto-picks batches by earliest expiry; **expired batches can never be sold**.
- FR-16 A sale may span several batches of one medicine.
- FR-17 Discount (amount or %) with an upper limit by role (Cashier max configurable, default 10%).
- FR-18 Payment method recorded; sale gets a sequential invoice number.
- FR-19 Selling more than available stock is rejected, even if two cashiers sell at once.
- FR-20 Printable invoice page.
- FR-21 Manager/Admin can void a sale; stock is restored to the original batches; reason required.

**FR-ALERTS**
- FR-22 Dashboard cards: Expired, Expiring in 30 / 60 / 90 days, Low stock (≤ reorder level), Out of stock.
- FR-23 Lists behind each card are clickable and exportable.

**FR-REPORTS**
- FR-24 Sales (daily/monthly), profit estimate (sale − purchase price of the batch), stock valuation, top sellers, expired/wasted stock loss. CSV export.

**FR-AUDIT**
- FR-25 Log logins, user changes, stock adjustments, voids, imports (who, what, when).

## 6. Non-functional requirements

| Area | Requirement |
|---|---|
| **Correctness** | Stock never goes negative; sale + stock deduction + movement are one atomic transaction |
| **Performance** | Medicine search < 300 ms with 10,000 medicines; page load < 2 s on a normal connection |
| **Security** | See SECURITY_ARCHITECTURE.md (server-side RBAC, hashed passwords, validation, rate limiting) |
| **Availability** | Best effort on free tier; cold-start delay acceptable |
| **Usability** | A cashier completes a sale in ≤ 5 interactions; keyboard friendly |
| **Maintainability** | TypeScript, single codebase, layered modules, ≥ 70% tests on stock/sales logic |
| **Portability** | No vendor lock-in beyond PostgreSQL; everything runs locally with one command |
| **Cost** | 0 BDT/month |
| **Data integrity** | Money as `NUMERIC(12,2)`; timestamps in UTC; expiry as `DATE` |
| **Backup** | Scheduled dump of the database (see DEPLOYMENT_ARCHITECTURE.md) |
| **Accessibility** | Keyboard navigation, sufficient contrast, labels on inputs |

## 7. Success criteria (what "done" means)

- A visitor can log in with a demo account and complete: import medicines → receive stock → sell → see expiry alert → void sale → view report.
- Two simultaneous sales of the last unit: exactly one succeeds (automated test).
- Expired batch cannot be sold by any path (UI or API).
