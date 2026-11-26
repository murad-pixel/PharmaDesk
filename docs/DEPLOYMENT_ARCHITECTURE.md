# DEPLOYMENT_ARCHITECTURE.md

**Goal:** a public live demo at **0 BDT/month**, reproducible locally with one command.

> Free-tier limits and terms change. Re-check the current Vercel Hobby and Neon free-plan pages before you deploy. Vercel Hobby is meant for non-commercial use, which fits a portfolio.

## 1. Hosting strategy

| Component | Service (free tier) | Notes |
|---|---|---|
| App (UI + API) | **Vercel Hobby** | Git push → automatic deploy, preview URL per pull request, HTTPS included |
| Database | **Neon PostgreSQL (free)** | Serverless Postgres, pooled connection string, may pause when idle (first request slower) |
| Source + CI | **GitHub (free)** + GitHub Actions | Tests, lint, backup job |
| Domain | `*.vercel.app` | A custom domain costs money, so skip it |
| Error monitoring | Vercel logs (optional: Sentry free tier) | Keep it simple at first |
| Uptime check | UptimeRobot free (pings `/api/v1/health`) | Also helps keep the app warm |

**Alternatives if limits become a problem:** Render free web service + Render/Supabase Postgres, or run everything locally with Docker for demos. Because the app is plain Next.js + plain PostgreSQL, switching costs a few hours.

## 2. Environments

| Env | Where | Database | Purpose |
|---|---|---|---|
| **Local** | Your laptop, `docker compose up` (Postgres) + `npm run dev` | Local Docker Postgres, seeded | Development |
| **Preview** | Vercel preview deployments (per PR) | A separate Neon **branch** | Review/test changes safely |
| **Production** | Vercel production | Neon main branch | Public demo |

Never point Preview or Local at the production database.

## 3. Database hosting and migrations

- Two connection strings: `DATABASE_URL` (pooled, used by the app) and `DIRECT_URL` (direct, used only by `prisma migrate`).
- Migrations are committed (`prisma/migrations`) and applied with `prisma migrate deploy` as a step in the production deploy workflow, **never** `migrate dev` or `db push` in production.
- Rule: migrations are additive when possible (add column → deploy code → remove old column later).
- Required extension: `pg_trgm` (enabled in the first migration).
- **Demo data reset:** a protected script (`npm run seed:demo`) restores seed data. It refuses to run if `NODE_ENV=production` and `DEMO_MODE` isn't `true`.

## 4. Environment variables

| Variable | Example / notes | Secret |
|---|---|:-:|
| `DATABASE_URL` | Neon pooled URL | ✔ |
| `DIRECT_URL` | Neon direct URL (migrations only) | ✔ |
| `JWT_SECRET` | ≥ 32 random bytes, different per environment | ✔ |
| `APP_URL` | `https://pharmadesk.vercel.app` (used for Origin check) | |
| `DEMO_MODE` | `true` / `false` | |
| `SESSION_HOURS` | `12` | |
| `LOGIN_MAX_ATTEMPTS` | `5` | |
| `NEXT_PUBLIC_APP_NAME` | Public, safe to expose | |

Rules: only `NEXT_PUBLIC_*` reaches the browser; the app validates env vars with Zod at startup and **fails fast** if one is missing; `.env.example` is committed, real `.env` never.

## 5. CI/CD strategy

**Branching:** `main` (production) is protected; work happens on short-lived feature branches and merges by pull request.

**CI (GitHub Actions) on every pull request**
1. Install (`npm ci`) with dependency cache
2. Lint + type-check (`eslint`, `tsc --noEmit`)
3. Unit and integration tests (Vitest) against a **Postgres service container**
4. Build (`next build`)
5. `npm audit --audit-level=high`
6. (Before release) Playwright end-to-end smoke tests

**CD**
- Merge to `main` → Vercel builds and deploys production automatically.
- A GitHub Action runs `prisma migrate deploy` against production **before** the new code receives traffic (or as the Vercel build command guarded by env check).
- PRs get a preview URL with a Neon branch DB.

**Rollback:** Vercel "Promote previous deployment" (instant). Database rollback = forward-fix migration, or restore from backup for disasters.

## 6. Backup and recovery

| What | How | Frequency |
|---|---|---|
| Logical backup | Scheduled GitHub Action runs `pg_dump` → stored as a private workflow artifact (retention ~30 days) | Weekly (daily if you want) |
| Point-in-time restore | Neon's built-in history (window is limited on the free plan; check current limit) | Automatic |
| Rebuild from zero | `prisma migrate deploy` + `npm run seed:demo` | On demand |

Do a **restore drill once** (restore the dump to a local DB) so you know it works.

## 7. Observability and operations

- `/api/v1/health` (no DB details) for uptime checks.
- Structured server logs (JSON): request id, user id, route, status, duration. No secrets, no request bodies.
- Audit log table for business events; admin page to view it.
- README includes: architecture diagram, live URL, demo credentials, setup steps, known limits (cold start).

## 8. Performance and cost guard-rails

- Use the Neon **pooled** URL and one shared Prisma client to avoid exhausting connections in serverless.
- Add indexes listed in DATABASE_DESIGN.md; paginate every list.
- Stay inside free limits: no heavy cron, no large file storage (Excel imports are processed in memory and not stored).
- Expect a few seconds of delay on the first request after idle time; show loading states.

## 9. Local development setup (target experience)

```bash
git clone <repo> && cd pharmadesk
cp .env.example .env
docker compose up -d        # local Postgres
npm install
npx prisma migrate dev
npm run seed:demo
npm run dev                 # http://localhost:3000
```

## 10. Deployment checklist

- [ ] New random `JWT_SECRET` for production
- [ ] `DEMO_MODE` set deliberately
- [ ] Migrations applied, `pg_trgm` enabled
- [ ] Security headers verified
- [ ] Health check and uptime monitor configured
- [ ] Backup workflow ran at least once, restore tested
- [ ] README with live link and demo logins
