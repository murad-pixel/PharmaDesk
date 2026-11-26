# SECURITY_ARCHITECTURE.md

**Threat model (realistic for this project):** a public demo site on the internet, with fake data but real attackers' bots. Goals: nobody gets in without credentials, nobody exceeds their role, nobody corrupts stock or money data, and a mistake never leaks secrets. This is not a regulated medical system (no real patient data is stored — see §8).

## 1. Authentication

| Item | Decision | Why |
|---|---|---|
| Method | Email + password | Simple; no third-party cost |
| Password hashing | **bcrypt (cost 12)** or argon2id | Slow hash; bcrypt is well supported on Vercel |
| Password policy | Min 10 chars, checked against a small common-password list; no composition rules | NIST-style, usable |
| Session | **Signed JWT** (`jose`, HS256 or EdDSA) in an **httpOnly, Secure, SameSite=Lax** cookie, lifetime 12 h | JS cannot read it (XSS-resistant); no localStorage tokens |
| Revocation | `users.token_version` stored in the JWT; mismatch → 401. Bump on password change, deactivation, role change | Instant logout without a sessions table |
| Brute force | 5 failed logins → 15 min lock per account **and** rate limit per IP | Stops credential stuffing |
| Login errors | Same message for unknown email and wrong password; constant-time compare | No user enumeration |
| Demo accounts | Only when `DEMO_MODE=true`; demo data resets on schedule; demo users cannot change passwords or manage users | Safe public demo |

## 2. Authorization

- **RBAC with three roles.** One permission map in code, for example:

```ts
const can = {
  'sale:create':     ['CASHIER','MANAGER','ADMIN'],
  'sale:void':       ['MANAGER','ADMIN'],
  'stock:adjust':    ['MANAGER','ADMIN'],
  'medicine:write':  ['MANAGER','ADMIN'],
  'report:read':     ['MANAGER','ADMIN'],
  'user:manage':     ['ADMIN'],
}
```
- `requireRole()` runs on **every** route handler (deny by default; a route with no check fails a test).
- **Tenant scoping:** every query includes `pharmacy_id` from the session, never from the request.
- **Object-level checks (IDOR):** cashiers can read only their own sales; all lookups are `where id = ? AND pharmacy_id = ?`; foreign IDs return 404.
- **Business limits:** cashier discount ≤ configured max; Manager cannot create Admins.
- UI hiding is cosmetic only.

## 3. Data protection

| Data | Protection |
|---|---|
| In transit | HTTPS only (Vercel/Neon enforce TLS), HSTS header |
| At rest | Neon encrypts storage; passwords hashed; no card numbers or payment credentials stored at all |
| Secrets | Environment variables only; never in Git; `.env*` in `.gitignore`; secret scanning enabled on GitHub |
| Logs | No passwords, tokens, or full request bodies; truncate IPs in audit logs |
| Errors | Generic messages to clients; detail only in server logs |
| Backups | Dumps stored as private, expiring GitHub artifacts (no secrets inside) |
| Minimisation | No customer personal data in MVP — the safest data is data you don't collect |

## 4. Input validation and output handling

1. **Zod schemas on every route** (body, query, params). Unknown fields are stripped; types, lengths, ranges enforced (quantity 1–10,000, money ≥ 0 with 2 decimals).
2. **SQL injection:** Prisma parametrises queries. The few raw queries (`FOR UPDATE`, search) use tagged templates with bound parameters, never string concatenation.
3. **XSS:** React escapes by default; never use `dangerouslySetInnerHTML`; Content-Security-Policy (§6).
4. **Excel import:** `.xlsx` only (check MIME *and* magic bytes), ≤ 2 MB, ≤ 5,000 rows, processed in memory, formulas never evaluated, cell text length-limited. Macros are not supported by `.xlsx`, and `.xlsm` is rejected.
5. **CSV export:** prefix cells beginning with `= + - @` with `'` to prevent spreadsheet formula injection.
6. **Business-rule validation on the server** (price from DB, stock availability, expiry) — the client is never trusted for prices or totals.

## 5. Common web vulnerabilities (OWASP Top 10 mapping)

| Risk | Mitigation |
|---|---|
| A01 Broken access control | RBAC on every route, tenant scoping, IDOR tests |
| A02 Cryptographic failures | TLS, bcrypt, strong random `JWT_SECRET` (≥ 32 bytes) |
| A03 Injection | Prisma + Zod, parametrised raw SQL, no `eval` |
| A04 Insecure design | Transactions + row locks, void-not-delete, append-only ledger |
| A05 Security misconfiguration | Security headers, production env checks at boot, no debug output |
| A06 Vulnerable components | Dependabot + `npm audit` in CI, lockfile committed |
| A07 Authentication failures | Lockout, rate limit, token revocation, strong hashing |
| A08 Integrity failures | Pinned dependencies, protected `main` branch, CI required |
| A09 Logging failures | Audit log for sensitive actions; alerting on repeated failed logins |
| A10 SSRF | App makes no user-controlled outbound requests |
| CSRF | SameSite=Lax cookie + `Origin`/`Host` check on all non-GET requests + JSON-only content type |
| Clickjacking | `frame-ancestors 'none'` |
| Race conditions | DB transactions, idempotency key on sales |
| DoS / abuse | Rate limits, pagination caps, upload caps |

## 6. HTTP security headers

```
Content-Security-Policy: default-src 'self'; img-src 'self' data:; script-src 'self' 'nonce-…'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'
Strict-Transport-Security: max-age=63072000; includeSubDomains
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(self), microphone=(), geolocation=()
```
(Camera is allowed only for same origin, needed for barcode scanning.)

## 7. Rate limiting (free approach)

Serverless instances don't share memory, so use the database: a small `rate_limits(key, window_start, count)` table with an atomic upsert for login and write endpoints. If traffic grows, swap for Upstash Redis free tier. Limits are listed in API_DOCUMENTATION.md §10.

## 8. Compliance and honesty

- The project stores **no real patient data** and no payment credentials. State this clearly in the README ("demo with synthetic data, not for real clinical use").
- If it were used by a real pharmacy: add a privacy policy, data-retention rules, and review local drug-sale record-keeping laws (controlled-drug logs, prescription retention). `is_controlled` already exists in the schema to support that later.

## 9. Security testing checklist

- [ ] Every route returns 401 without a session and 403 with the wrong role (automated matrix test).
- [ ] Cashier cannot read another cashier's sale (IDOR test).
- [ ] Concurrent sale test: stock never negative.
- [ ] Expired batch cannot be sold via API.
- [ ] Login lockout works; error messages identical for wrong email/password.
- [ ] Oversized / wrong-type / formula-containing Excel upload rejected.
- [ ] CSV export neutralises formulas.
- [ ] `npm audit` clean (no high/critical); Dependabot on.
- [ ] Headers verified (securityheaders.com or similar scan).
- [ ] No secrets in repo history (run gitleaks once).

## 10. Residual risks (accepted for MVP)

- JWT-only sessions are valid until `token_version` changes or expiry (max 12 h).
- DB-based rate limiting is simple, not perfect.
- No 2FA. Acceptable for a demo; add TOTP for Admin if used for real.
