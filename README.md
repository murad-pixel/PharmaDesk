# PharmaDesk

A full-stack, multi-tenant, audit-ready **Pharmacy & Medical Store Management System** built with **Next.js 16 (App Router)**, **TypeScript**, **Prisma ORM**, and **PostgreSQL**.

---

## Core Features

- **Authentication & Role-Based Access Control (RBAC)**
  - Cookie-based `HttpOnly` JWT authentication (`jose`), `bcryptjs` password hashing, rate-limited brute-force lockout, and session revocation via `token_version`.
  - Three roles: **ADMIN**, **MANAGER**, and **CASHIER** with route-level and API-level permission enforcement.
- **Medicine Catalog & Bulk Excel Import**
  - Categories and medicines CRUD with fast PostgreSQL trigram search.
  - Multi-step `.xlsx` bulk catalog import (`exceljs`) with validation preview, duplicate barcode handling, and spreadsheet formula-injection protection.
- **Suppliers & Purchasing**
  - Supplier directory and multi-item purchase order entry.
  - Transactional stock receiving that automatically creates dated inventory batches and records immutable `PURCHASE_RECEIVED` ledger entries, plus supplier payment tracking.
- **Batch Inventory & Expiry Management (FEFO)**
  - Batch-level quantity, purchase cost, selling price, and expiry date tracking.
  - Stock adjustments with reason codes, expired-stock write-off workflows, low-stock/expiry alerts, and a stock ledger consistency verifier.
  - Database-level `CHECK (quantity >= 0)` constraint and append-only `stock_movements` trigger enforcement.
- **Point of Sale (POS) & Sales Engine**
  - Fast product lookup, keyboard barcode entry, and live webcam/camera barcode scanning (`@zxing/browser`).
  - Atomic **FEFO (First Expired, First Out)** multi-batch allocation using PostgreSQL row locks (`SELECT ... FOR UPDATE`).
  - Idempotent checkout (`clientRequestId`), sequential invoice numbering (`INV-YYYY-XXXXXX`), server-enforced cashier discount limits, printable receipts, and full sale voiding with automatic batch stock restoration.
- **Executive Dashboard & Financial Reports**
  - Today's sales KPIs, low-stock and expiring-soon alerts, and a 7-day revenue trend chart (`recharts`).
  - Tabbed reports for **Sales Summary**, **Profit & Margin (COGS)**, **Stock Valuation (Cost & Retail)**, **Top-Selling Medicines**, and **Expiry Wastage**, with 1-click formula-safe CSV export.
- **Administration & Audit Trail**
  - Pharmacy profile, receipt footer, currency symbol, low-stock threshold, and cashier discount settings (`/admin/settings`).
  - Staff user management (`/admin/users`) and filterable audit log viewer (`/admin/audit`).

---

## Tech Stack

- **Framework:** Next.js 16 (App Router, Turbopack), React 19, TypeScript
- **Styling & UI:** Tailwind CSS v4, Lucide Icons, Recharts
- **Validation & Forms:** Zod, React Hook Form
- **Database & ORM:** PostgreSQL 16+, Prisma ORM (`decimal.js` for financial precision)
- **Authentication & Security:** `jose` (JWT in `HttpOnly` cookies), `bcryptjs`, Origin-header CSRF protection, strict HTTP security headers
- **Excel & Scanning:** `exceljs`, `@zxing/browser`
- **Testing:** Vitest (unit & integration), Playwright (E2E)

---

## Project Structure

```text
├── prisma/
│   ├── schema.prisma        # Multi-tenant PostgreSQL schema
│   ├── migrations/          # SQL migrations, triggers, and constraints
│   └── seed.ts              # Synthetic demo dataset (medicines, batches, sales)
├── src/
│   ├── app/
│   │   ├── (auth)/          # Login page
│   │   ├── (app)/           # Protected pages (pos, inventory, purchases, sales, reports, admin, etc.)
│   │   └── api/v1/          # REST API endpoints
│   ├── components/          # Shared UI components & layout shell
│   ├── features/            # Feature-specific client views
│   └── server/
│       ├── config/          # Environment validation
│       ├── lib/             # Auth, CSV export, Prisma client, RBAC, rate limiter
│       └── modules/         # Domain schemas & transactional services
├── tests/
│   ├── phase0/ ... phase6/  # Automated Vitest integration & concurrency tests
├── docker-compose.yml       # Local PostgreSQL 16 container setup
└── .env.example             # Environment variable template
```

---

## Getting Started

### 1. Prerequisites
- **Node.js** 20+
- **PostgreSQL** 16+ (or Docker with Docker Compose)

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env` and update values as needed:
```bash
cp .env.example .env
```

Generate a strong `JWT_SECRET` (minimum 32 characters):
```bash
openssl rand -base64 32
```

Example `.env`:
```env
DATABASE_URL="postgresql://pharmadesk:pharmadesk_dev_password@localhost:5432/pharmadesk?schema=public"
DIRECT_URL="postgresql://pharmadesk:pharmadesk_dev_password@localhost:5432/pharmadesk?schema=public"
JWT_SECRET="replace-with-a-32-byte-minimum-random-secret-key"
SESSION_HOURS="12"
LOGIN_MAX_ATTEMPTS="5"
APP_URL="http://localhost:3000"
DEMO_MODE="true"
NEXT_PUBLIC_APP_NAME="PharmaDesk"
```

### 4. Start PostgreSQL & Migrate the Database
Using the included Docker Compose configuration:
```bash
docker compose up -d
```

Generate the Prisma client, apply migrations, and seed demo data:
```bash
npm run prisma:generate
npm run prisma:deploy
npm run seed:demo
```

### 5. Run the Development Server
```bash
npm run dev
```

Open **http://localhost:3000** in your browser.

---

## Demo Accounts

When `npm run seed:demo` has been run, the following pre-configured accounts are available:

| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin** | `admin@demo.com` | `AdminDemo#2026` |
| **Manager** | `manager@demo.com` | `ManagerDemo#2026` |
| **Cashier** | `cashier@demo.com` | `CashierDemo#2026` |

---

## Scripts & Testing

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js development server with Turbopack |
| `npm run build` | Build production bundle |
| `npm run start` | Start production server |
| `npm run typecheck` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run lint` | Run ESLint |
| `npm run test` | Run Vitest unit & integration test suite |
| `npm run test:e2e` | Run Playwright end-to-end tests |
| `npm run seed:demo` | Seed realistic demo pharmacy data |

---

## Post-MVP Backlog

Planned future enhancements are tracked in [`BACKLOG.md`](./BACKLOG.md), including customer credit/loyalty accounts, partial returns, offline PWA support, automated SMS/email alerts, live payment gateway integration, Bangla localization, and dark mode.
