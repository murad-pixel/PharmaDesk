# SYSTEM_ARCHITECTURE.md

## 1. Architecture at a glance

**Style:** Modular monolith — one Next.js application (UI + API) and one PostgreSQL database.

```mermaid
flowchart LR
  B[Browser<br/>React UI + camera scanner] -->|HTTPS| N[Next.js on Vercel<br/>Pages + Route Handlers]
  N -->|SQL via Prisma| D[(PostgreSQL on Neon)]
  N -.->|scheduled backup| G[GitHub Actions<br/>pg_dump artifact]
```

## 2. Technology choices and why

| Layer | Choice | Why | Rejected alternative |
|---|---|---|---|
| Framework | **Next.js (App Router) + TypeScript** | One codebase, one deploy, free on Vercel, great portfolio signal | Separate React + Express: two deploys, two hosts, CORS, more to maintain |
| UI | **Tailwind CSS + shadcn/ui** | Fast, accessible components, no license cost | Material UI (heavier) |
| Data fetching | **TanStack Query** (client) + server components (read-only pages) | Caching, loading states, simple mutations | Redux (overkill) |
| Forms/validation | **React Hook Form + Zod** (same Zod schemas used on server) | One validation definition for both sides | Manual validation |
| Database | **PostgreSQL (Neon free tier)** | ACID transactions and row locks are essential for stock | MongoDB (weak for relational stock data), SQLite (no free serverless host with concurrency) |
| ORM | **Prisma** (raw SQL only for `SELECT … FOR UPDATE`) | Type-safe, migrations, readable | Drizzle (also fine; Prisma has better learning material) |
| Auth | **Own credentials auth: bcrypt + signed JWT in httpOnly cookie** (`jose`) | Only 3 roles, no OAuth needed, no paid service | Auth0/Clerk (limits, overkill) |
| Excel import | **exceljs** (server side) | Streaming, validation friendly | Parsing in browser (hard to trust) |
| Barcode | **@zxing/browser** (or `html5-qrcode`) | Camera in browser, free | Hardware scanner SDKs |
| Charts | **Recharts** | Simple React charts | D3 (too heavy) |
| Testing | **Vitest** (unit/integration), **Playwright** (e2e) | Free, fast | Jest (fine, slower setup) |
| CI/CD | **GitHub Actions + Vercel Git integration** | Free | — |

> Free-tier limits change. Verify current Vercel Hobby and Neon free limits before deploying. Note that Vercel Hobby is intended for non-commercial use, which fits a portfolio.

## 3. Frontend architecture

```
src/
  app/                      # routes (App Router)
    (auth)/login
    (app)/dashboard
    (app)/pos
    (app)/medicines
    (app)/purchases
    (app)/inventory         # batches, adjustments, expiry
    (app)/sales
    (app)/reports
    (app)/admin             # users, settings, import, audit
    api/…                   # REST route handlers
  components/               # ui/ (shadcn), shared/, feature components
  features/                 # per-module client code: hooks, forms, tables
  lib/                      # api client, formatters, auth helpers
```

- **State:** server state in TanStack Query; the POS cart in a small local store (Zustand or React reducer). No global store beyond that.
- **Authorization in UI:** menus and buttons hidden by role (convenience only; the server enforces real rules).
- **POS screen** is a client component optimised for keyboard + scanner; other pages can be server-rendered tables.

## 4. Backend architecture

Layered inside the same app. Rule: **route handlers never contain business logic.**

```
src/server/
  modules/
    auth/        auth.service.ts, auth.schema.ts
    users/
    medicines/   medicines.service.ts, import.service.ts
    inventory/   batches, stock-movements, adjustments, expiry queries
    purchasing/
    sales/       sales.service.ts   <-- FEFO + transaction lives here
    reports/
    audit/
  db/            prisma client, transaction helper
  middleware/    requireAuth(), requireRole(), rateLimit(), validate()
```

Request flow:

```
Route handler → validate (Zod) → requireRole → service → Prisma transaction → audit log → JSON response
```

**Module dependency rules** (keeps it maintainable):
- `sales` and `purchasing` may call `inventory` (to change stock). `inventory` calls no one.
- `reports` only reads.
- All stock changes go through **one function** in `inventory` (`applyStockMovement`). Nothing else writes `batches.quantity`.

## 5. Key design decisions

**D1 — Batches hold the stock; movements are the ledger.**
`batches.quantity` is the fast-read value; `stock_movements` is an append-only history. Both are updated in the same transaction. A nightly/consistency test checks `batch.quantity == sum(movements)`.

**D2 — FEFO deduction with row locks.**
Inside a transaction: lock candidate batches (`SELECT … FOR UPDATE ORDER BY expiry_date`), deduct, insert `sale_items` per batch, insert movements. Two concurrent sales serialize on the locked rows.

**D3 — Expired = computed, not stored.** `expiry_date < CURRENT_DATE` in queries; no cron needed to "flip" a status. This removes a whole class of bugs and means dashboards are always correct.

**D4 — Prices are copied into `sale_items`** (sale price and cost price at time of sale), so later price changes never rewrite history.

**D5 — Void, don't delete.** Sales, purchases, and medicines are never hard-deleted.

**D6 — Invoice numbers** come from a per-pharmacy counter row locked in the same transaction (gap-free and unique).

**D7 — Money** is `NUMERIC(12,2)` and handled with `Decimal` in JS, never `number` arithmetic.

## 6. System communication

| From → To | How |
|---|---|
| Browser → server | HTTPS JSON REST; session via httpOnly cookie |
| Server → DB | Prisma over pooled connection (Neon pooler URL) |
| Camera → UI | Browser MediaDevices API (requires HTTPS) |
| Backup | GitHub Actions scheduled `pg_dump` |

No message queues, no caches, no background workers in the MVP.

## 7. Component relationships (sale flow)

```mermaid
sequenceDiagram
  participant C as Cashier UI
  participant R as POST /api/sales
  participant S as SalesService
  participant I as InventoryService
  participant DB as PostgreSQL
  C->>R: cart items + payment + discount
  R->>R: validate (Zod) + role check
  R->>S: createSale()
  S->>DB: BEGIN
  S->>I: allocateFEFO(medicineId, qty) (locks batches)
  I->>DB: SELECT … FOR UPDATE (non-expired, ordered)
  I->>DB: UPDATE batches, INSERT stock_movements
  S->>DB: INSERT sales, sale_items, next invoice no.
  S->>DB: COMMIT
  S-->>C: sale + invoice id
```

## 8. Technical risks

| # | Risk | Impact | Mitigation |
|---|---|---|---|
| R1 | Stock race conditions | Wrong stock | Transactions + row locks + concurrency test |
| R2 | Free-tier cold starts / sleeping DB | First request slow | Accept; show loading states; document it in README |
| R3 | Free-tier limit changes | Deployment breaks | Keep app portable (plain Postgres, `docker-compose` for local) |
| R4 | Excel import with messy data | Bad catalog | Preview + per-row errors + size/row limits |
| R5 | Camera scanning unreliable in low light | Poor UX | Manual search always available; scanner is a shortcut |
| R6 | Scope creep | Never finished | MVP list frozen in PROJECT_REQUIREMENTS.md |
| R7 | Free DB data loss | Demo disappears | Scheduled dumps + seed script to rebuild |
| R8 | Floating-point money bugs | Wrong totals | `NUMERIC` + `Decimal`, tests on totals |
| R9 | Serverless connection exhaustion | Random 500s | Use Neon pooled connection string, single Prisma client |

## 9. Evolution path (not built now)

Multi-branch (add branch switcher; `pharmacy_id` already present) → partial returns → offline PWA → email alerts → customers/credit. Each fits the current module boundaries.
