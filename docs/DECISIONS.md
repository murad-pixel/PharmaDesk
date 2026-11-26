# Architecture & Implementation Decisions

This log records clarifications and minor implementation decisions aligned with the eight approved specification documents.

| Date | Topic | Decision | Reason |
|---|---|---|---|
| 2026-11-27 | Spec files location | Moved the 8 specification `.md` files into `/docs` | Keeps repository root clean for the Next.js application and matches `DEVELOPMENT_ROADMAP.md §7` and `SYSTEM_ARCHITECTURE.md`. |
| 2026-11-27 | `rate_limits` table | Added `rate_limits(key, window_start, count)` to Prisma schema | Required by `SECURITY_ARCHITECTURE.md §7` for serverless DB-backed rate limiting (login and write endpoints). |
| 2026-11-27 | `sales.client_request_id` | Added nullable `client_request_id` with unique `(pharmacy_id, client_request_id)` | Required by `API_DOCUMENTATION.md §7` for idempotent `POST /api/v1/sales` requests. |
| 2026-11-27 | `import_previews` table | Added `import_previews(id, pharmacy_id, user_id, token, rows_json, expires_at)` | Supports stateless/serverless two-step `.xlsx` import (`preview` → `commit` via `importToken` with 900s TTL) on Vercel without server memory state. |
| 2026-11-27 | Local PostgreSQL fallback | Added `docker-compose.yml` for standard local Docker Postgres; local dev/test runs can also target local PostgreSQL when Docker daemon access is unavailable. | Ensures 100% reproducible local setup (`DEPLOYMENT_ARCHITECTURE.md §9`) and local verification without altering production Neon behavior. |
