# DEVELOPMENT_ROADMAP.md

**Assumption:** one developer, about 10–15 hours/week → **9 weeks** to a deployed MVP. If you work full-time, roughly halve it. Order is chosen so the **riskiest logic (stock + sales) is built and tested first**, and every phase ends with something demo-able.

## 1. Phases and milestones

| Phase | Weeks | Scope | Milestone (exit criteria) |
|---|---|---|---|
| **0. Foundation** | 1 | Repo, Next.js + TS, Tailwind/shadcn, Prisma, Docker Postgres, lint/CI, env validation, base schema + migrations, seed script skeleton | `npm run dev` works; CI green on an empty PR; DB migrates from scratch |
| **1. Auth & users** | 2 | Login/logout, session cookie, RBAC helper, user management (Admin), login rate limit/lockout, app shell + role-based nav | Three roles can log in and see correct menus; role matrix test passes |
| **2. Catalog** | 3 | Categories, medicine CRUD, trigram search, Excel import (template, preview, commit) | Import 500-row sample with errors shown per row; search < 300 ms |
| **3. Stock & purchasing** | 4 | Suppliers, purchases (create batches), `applyStockMovement`, batch list, adjustments, write-off | Receive stock → batch appears → movements ledger matches quantity |
| **4. POS & sales** | 5–6 | POS screen, FEFO allocation, transactions + locks, invoice numbering, discount rules, payment method, invoice print, void sale, idempotency key, camera barcode scan | Concurrency test passes; expired batch unsellable; void restores exact batches |
| **5. Dashboard & reports** | 7 | Alert summary cards, expiry/low-stock lists, sales/profit/valuation/top/wastage reports, CSV export | Numbers in reports reconcile with ledger on seed data |
| **6. Audit, hardening, polish** | 8 | Audit log + page, security headers, validation review, a11y pass, responsive pass, empty/error states, consistency-check tool | Security checklist (SECURITY_ARCHITECTURE.md §9) all ticked |
| **7. Release** | 9 | Production deploy, backups + restore drill, demo mode & seed, README with screenshots/GIFs, short demo video | Live URL works; recruiter can complete the demo journey in 5 min |

**Buffer:** keep 1 spare week; free-tier/deployment surprises and scanner quirks happen.

## 2. Dependencies (what blocks what)

```mermaid
flowchart LR
  F[0 Foundation] --> A[1 Auth & RBAC]
  A --> C[2 Catalog]
  C --> S[3 Stock & Purchasing]
  S --> P[4 POS & Sales]
  S --> R[5 Dashboard & Reports]
  P --> R
  P --> H[6 Hardening]
  R --> H
  H --> D[7 Release]
```

Specific dependencies:
- Sales needs batches → needs medicines → needs auth for `user_id`.
- Reports need real transactions → build after POS; use seed data to develop early.
- Audit hooks are designed in Phase 1 (helper) but the UI comes in Phase 6.
- Camera scanning needs HTTPS (works on localhost and Vercel; test on a real phone before finishing).

## 3. MVP boundaries (freeze list)

**In:** everything in PROJECT_REQUIREMENTS.md §4.
**Not now:** customers, partial returns, offline mode, email/SMS, live payment gateways, multi-branch UI, Bangla translation, dark mode. Park these in a `BACKLOG.md`; do not start them before Phase 7 is done.

## 4. Testing strategy

| Level | Tool | What to test | Target |
|---|---|---|---|
| **Unit** | Vitest | FEFO allocation, discount/VAT math with Decimal, invoice numbering, permission map, Zod schemas, import row validation | ≥ 80% on `sales`, `inventory` modules |
| **Integration (API + real Postgres)** | Vitest + Postgres service container | Each endpoint: happy path, validation error, 401/403, tenant isolation; purchase → stock; sale → stock; void → stock restored | All endpoints covered |
| **Concurrency** | Vitest, parallel requests | Two sales of last unit → exactly one succeeds; 20 parallel sales never produce negative stock; duplicate `clientRequestId` returns one sale | Must pass before Phase 4 exit |
| **Data integrity** | Script | `batch.quantity == sum(movements)` after random operations (property-style test) | Run in CI |
| **End-to-end** | Playwright | J1–J5 journeys from UI_UX_DESIGN.md: login, import, receive, sell, void, expiry alert | 5–8 smoke tests |
| **Security** | Vitest + manual | Role/route matrix, IDOR, upload abuse, CSV formula, lockout, headers | Checklist in security doc |
| **Accessibility / responsive** | axe (Playwright), manual on phone | POS keyboard flow, mobile layouts | No critical axe issues |
| **Manual exploratory** | You + 1 friend | Try to break POS; wrong inputs; slow network | Before release |

**Test data:** deterministic seed (fixed random seed) so reports have known expected values.

## 5. Definition of done (per feature)

1. Works for each allowed role and is blocked for others.
2. Input validated (Zod) and errors shown clearly.
3. Tests written (unit/integration as applicable).
4. No type errors, lint clean, CI green.
5. Audit log written for sensitive actions.
6. Empty/loading/error states handled.
7. Documentation updated (API doc or README) if behaviour changed.

## 6. Risk-driven order of work

| Risk | Reduced by |
|---|---|
| Stock correctness | Build + test `inventory` and `sales` services in Phases 3–4 before polishing UI |
| Scope creep | Freeze list + BACKLOG.md |
| Burnout / unfinished | Each phase ends with a demo-able increment; weekly review |
| Free-tier surprises | Deploy a "hello world" with DB in Phase 0 and keep deploying every phase (don't wait until week 9) |
| Barcode scanner flakiness | Prototype scanner on a real phone in Phase 2, manual search is always the fallback |

## 7. Portfolio deliverables (Phase 7)

README (problem, features, architecture diagram, tech choices, how to run), live demo link + demo logins, 60–90 second demo video/GIF, screenshots of POS and dashboard, this `/docs` folder, test coverage badge, and a short "what I'd do next" section.

## 8. Suggested weekly rhythm

Plan Monday (pick tasks from the phase) → build → Friday: deploy to preview, run tests, tick the milestone list. Keep commits small and PRs reviewed by yourself with a checklist.
