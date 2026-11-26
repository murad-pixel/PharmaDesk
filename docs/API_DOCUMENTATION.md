# API_DOCUMENTATION.md

**Base URL:** `/api/v1` · **Format:** JSON (UTF-8) · **Auth:** httpOnly session cookie (set by login) · **Time:** ISO 8601 UTC · **Money:** strings with 2 decimals (`"125.50"`)

Roles: `C` = Cashier, `M` = Manager, `A` = Admin. "Any" = any logged-in user. Every endpoint is also scoped to the user's `pharmacy_id` on the server (never taken from the request).

## 1. Conventions

**Success**
```json
{ "data": { ... }, "meta": { "page": 1, "pageSize": 20, "total": 134 } }
```
`meta` only appears on lists.

**Error**
```json
{ "error": { "code": "INSUFFICIENT_STOCK", "message": "Only 12 left in stock", "details": [ { "field": "items[0].quantity", "issue": "max 12" } ] } }
```

| HTTP | When |
|---|---|
| 200 / 201 / 204 | OK / created / no content |
| 400 | Validation failed (`VALIDATION_ERROR`) |
| 401 | Not logged in / session expired |
| 403 | Role not allowed |
| 404 | Not found (also used for other pharmacy's data) |
| 409 | Conflict: duplicate, insufficient stock, already voided |
| 413 | Upload too large |
| 429 | Rate limited |
| 500 | Unexpected (generic message, details only in server logs) |

**Pagination/sort:** `?page=1&pageSize=20&sort=-created_at&q=search`. Max `pageSize` = 100.
**Mutating requests** must send `Content-Type: application/json` (except import upload) and a same-origin `Origin` header.

## 2. Auth

| Method | Path | Role | Purpose |
|---|---|---|---|
| POST | `/auth/login` | public (rate limited) | Sign in |
| POST | `/auth/logout` | Any | Clear session |
| GET | `/auth/me` | Any | Current user |
| POST | `/auth/change-password` | Any | Change own password |

`POST /auth/login`
```json
// request
{ "email": "cashier@demo.com", "password": "••••••••" }
// 200 response (cookie set)
{ "data": { "id": "u_1", "name": "Rafi", "role": "CASHIER" } }
// 401: { "error": { "code": "INVALID_CREDENTIALS", "message": "Email or password is incorrect" } }
// 429: too many attempts / temporary lock
```

## 3. Users (Admin)

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/users` | A | List |
| POST | `/users` | A | Create `{name,email,role,password}` |
| PATCH | `/users/:id` | A | Update name/role/is_active |
| POST | `/users/:id/reset-password` | A | Set new password, revokes sessions |

## 4. Medicines & categories

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/medicines` | Any | List/search (`q`, `categoryId`, `active`, `lowStock`) |
| GET | `/medicines/search` | Any | Fast POS search: `?q=napa` or `?barcode=8901…` (max 20 results) |
| GET | `/medicines/:id` | Any | Detail + batches |
| POST | `/medicines` | M,A | Create |
| PATCH | `/medicines/:id` | M,A | Update (incl. `is_active`) |
| POST | `/medicines/import/preview` | M,A | Upload `.xlsx` (multipart), returns validation result, **writes nothing** |
| POST | `/medicines/import/commit` | M,A | Commit a previewed import by `importToken` |
| GET | `/medicines/import/template` | M,A | Download blank template |
| GET/POST/PATCH | `/categories` | Any / M,A / M,A | Categories |

`GET /medicines/search?q=nap` → 200
```json
{ "data": [ {
  "id": "m_1", "brandName": "Napa", "genericName": "Paracetamol", "strength": "500 mg",
  "dosageForm": "TABLET", "barcode": "8901234567890",
  "sellableStock": 120, "nextExpiry": "2027-03-31", "unitPrice": "2.00"
} ] }
```
`unitPrice` is the price of the batch that would be sold first (FEFO).

`POST /medicines`
```json
{ "brandName":"Napa","genericName":"Paracetamol","manufacturer":"Beximco","categoryId":"c_1",
  "strength":"500 mg","dosageForm":"TABLET","barcode":"8901234567890","packSize":10,"reorderLevel":50 }
// 201 → { "data": { "id": "m_1", ... } }   409 DUPLICATE_MEDICINE / DUPLICATE_BARCODE
```

`POST /medicines/import/preview` → 200
```json
{ "data": { "importToken": "imp_9f3…", "expiresInSeconds": 900,
  "summary": { "rows": 120, "valid": 112, "duplicates": 5, "invalid": 3 },
  "errors": [ { "row": 14, "field": "dosageForm", "issue": "Unknown value 'tabltt'" } ] } }
```
Limits: ≤ 2 MB, ≤ 5,000 rows, `.xlsx` only. `commit` imports only valid rows; duplicates are skipped, never overwritten.

## 5. Inventory (batches, movements, alerts)

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/batches` | Any | List (`medicineId`, `expiry=expired|30|60|90`, `inStock`) |
| GET | `/batches/:id/movements` | M,A | Ledger of one batch |
| POST | `/inventory/adjustments` | M,A | Adjust a batch `{batchId, quantityChange, reason}` |
| POST | `/inventory/writeoff-expired` | M,A | `{batchIds:[...], reason}` writes off whole batches |
| GET | `/inventory/alerts/summary` | Any | Counts for dashboard cards |
| GET | `/inventory/alerts/low-stock` | Any | Low / out-of-stock list |
| GET | `/inventory/consistency-check` | A | Verify `batch.quantity == sum(movements)` |

`GET /inventory/alerts/summary`
```json
{ "data": { "expired": 4, "expiring30": 9, "expiring60": 15, "expiring90": 22, "lowStock": 11, "outOfStock": 3 } }
```

## 6. Suppliers & purchases

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET/POST/PATCH | `/suppliers` | M,A | CRUD (deactivate, no delete) |
| GET | `/purchases` | M,A | List |
| GET | `/purchases/:id` | M,A | Detail |
| POST | `/purchases` | M,A | Create + receive stock (atomic) |
| PATCH | `/purchases/:id/payment` | M,A | Update `paidAmount` |

`POST /purchases`
```json
{ "supplierId":"s_1","supplierInvoiceNo":"SI-8841","purchaseDate":"2026-11-23","paidAmount":"5000.00",
  "items":[ { "medicineId":"m_1","batchNo":"B2411","expiryDate":"2028-10-31",
              "quantity":500,"unitCost":"1.20","salePrice":"2.00" } ] }
// 201 → { "data": { "id":"p_1","totalAmount":"600.00" } }
// 400 expiry in the past is allowed only with ?allowExpired=true (A) — otherwise EXPIRY_IN_PAST
```

## 7. Sales (POS)

| Method | Path | Role | Purpose |
|---|---|---|---|
| POST | `/sales` | C,M,A | Create sale (FEFO, atomic) |
| GET | `/sales` | C(own),M,A | List (`from`,`to`,`status`,`soldBy`) |
| GET | `/sales/:id` | C(own),M,A | Detail / invoice data |
| POST | `/sales/:id/void` | M,A | Void with reason, restores stock |

`POST /sales`
```json
{ "items":[ { "medicineId":"m_1","quantity":15 } ],
  "discount": { "type":"PERCENT", "value": "5" },
  "paymentMethod":"CASH", "amountReceived":"100.00",
  "clientRequestId":"7c2e… (uuid, prevents double submit)" }
```
201 response
```json
{ "data": { "id":"sa_1","invoiceNo":"INV-2026-000123","subtotal":"30.00","discountAmount":"1.50",
  "vatAmount":"0.00","total":"28.50","change":"71.50",
  "items":[ { "medicineId":"m_1","batchNo":"B2401","quantity":10,"unitPrice":"2.00" },
            { "medicineId":"m_1","batchNo":"B2411","quantity":5,"unitPrice":"2.00" } ] } }
```
Errors: `409 INSUFFICIENT_STOCK` (with `available`), `403 DISCOUNT_LIMIT_EXCEEDED` for cashiers, `409 DUPLICATE_REQUEST` (same `clientRequestId`, returns the original sale instead), `400 VALIDATION_ERROR`.

Prices come **only from the server**; the client never sends a price.

`POST /sales/:id/void` → `{ "reason": "Wrong item sold" }` (reason ≥ 5 chars). `409 ALREADY_VOIDED`.

## 8. Reports (M,A) — all accept `from`, `to`; add `?format=csv` to download

| Method | Path | Returns |
|---|---|---|
| GET | `/reports/sales-summary` | Totals per day/month |
| GET | `/reports/profit` | Revenue, cost, estimated profit |
| GET | `/reports/stock-valuation` | Stock × purchase price per medicine |
| GET | `/reports/top-medicines` | Top N by quantity/revenue |
| GET | `/reports/wastage` | Value of expired/written-off stock |
| GET | `/dashboard` | (Any) Cards + 7-day chart data; cashier gets a reduced payload |

## 9. Admin

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET/PATCH | `/settings` | A (GET: Any) | Pharmacy name, VAT %, discount limit |
| GET | `/audit-logs` | A | Filter by `userId`, `action`, `from`, `to` |
| GET | `/health` | public | `{status:"ok"}` for uptime checks (no DB details) |

## 10. Authentication requirement summary

- Everything except `POST /auth/login` and `GET /health` requires a valid session (401 otherwise).
- Role is checked **on every request** server-side (403 otherwise); UI hiding is cosmetic.
- Rate limits: login 5 attempts / 15 min / IP+email; other endpoints 120 req/min/user.
- Idempotency: `POST /sales` supports `clientRequestId`.
- Versioning: breaking changes go to `/api/v2`.
