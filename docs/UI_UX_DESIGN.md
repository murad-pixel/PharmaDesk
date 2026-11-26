# UI_UX_DESIGN.md

**Design principle:** the cashier screen must be fast; everything else must be clear. Few colours, large touch targets, status always shown with colour **and** text/icon.

## 1. Pages and access

| Route | Page | Cashier | Manager | Admin |
|---|---|:-:|:-:|:-:|
| `/login` | Login | ✔ | ✔ | ✔ |
| `/dashboard` | Dashboard | ✔ (limited) | ✔ | ✔ |
| `/pos` | Point of sale | ✔ | ✔ | ✔ |
| `/sales` | Sales history | own only | all | all |
| `/sales/[id]` | Invoice detail / print | ✔ | ✔ | ✔ |
| `/medicines` | Medicine list | read | ✔ | ✔ |
| `/medicines/new`, `/[id]` | Add/edit medicine | — | ✔ | ✔ |
| `/medicines/import` | Excel import | — | ✔ | ✔ |
| `/inventory` | Batches & stock | read | ✔ | ✔ |
| `/inventory/expiry` | Expired / expiring list | read | ✔ | ✔ |
| `/inventory/adjust` | Adjust / write-off | — | ✔ | ✔ |
| `/purchases`, `/purchases/new` | Stock-in | — | ✔ | ✔ |
| `/suppliers` | Suppliers | — | ✔ | ✔ |
| `/reports` | Reports | — | ✔ | ✔ |
| `/admin/users` | Users | — | — | ✔ |
| `/admin/settings` | Pharmacy settings | — | — | ✔ |
| `/admin/audit` | Audit log | — | — | ✔ |
| `/403`, `/404` | Error pages | | | |

## 2. Navigation structure

Desktop: fixed left sidebar. Tablet/phone: top bar + hamburger drawer (POS gets a full-screen mode).

```
Dashboard
POS  (highlighted primary action)
Sales
Inventory ─ Batches · Expiry · Adjust
Medicines ─ List · Import
Purchases ─ List · New · Suppliers
Reports
Admin ─ Users · Settings · Audit      (Admin only)
[User menu: profile, logout]
```

Items the role cannot use are not rendered.

## 3. Page layouts

### Login
Centered card: email, password, "Sign in". Below it, a **"Try demo"** panel with three one-click demo accounts (Admin / Manager / Cashier) shown only when `DEMO_MODE=true`.

### Dashboard
```
┌ Stat cards (4) ─────────────────────────────────────────┐
│ Today's sales │ Today's invoices │ Low stock │ Expired  │
├─────────────────────────┬───────────────────────────────┤
│ Sales last 7 days (bar) │ Expiring soon (30/60/90 tabs) │
├─────────────────────────┼───────────────────────────────┤
│ Top 5 medicines         │ Low-stock list (reorder)      │
└─────────────────────────┴───────────────────────────────┘
```
Cards link to the filtered lists. Cashier sees only today's sales + alerts, no profit.

### POS (the most important screen)
```
┌ Search / scan bar (autofocus) ─────────────[📷 Scan]────┐
├───────────────────────────────┬─────────────────────────┤
│ Results list                  │ CART                    │
│  Napa 500mg  Stock 120  ৳2.00 │  Item  Qty  Price Total │
│  Napa Extra  Stock 0 (out)    │  …                      │
│  (↑↓ navigate, Enter adds)    │ ─────────────────────── │
│                               │ Subtotal / Discount /   │
│                               │ VAT / TOTAL             │
│                               │ Payment: ◉Cash ○bKash…  │
│                               │ Received / Change       │
│                               │ [ Complete sale (F9) ]  │
└───────────────────────────────┴─────────────────────────┘
```
- Keyboard: `/` focus search, `Enter` add, `F9` pay, `Esc` clear.
- A medicine whose nearest batch expires within 30 days shows an amber "expires soon" badge; expired batches never appear.
- Out-of-stock rows are greyed and not addable.
- Phone: results and cart become two tabs.

### Medicines list
Search + filters (category, form, active), table with stock and nearest expiry, row actions. Button: "Add medicine", "Import Excel".

### Import
Step 1 download template → Step 2 upload → Step 3 **preview table with per-row errors** → Step 4 confirm. Shows counts: new / duplicate / invalid.

### Inventory / Expiry
Table of batches (medicine, batch, expiry, qty, value). Tabs: Expired · ≤30 · ≤60 · ≤90 days. Row action (Manager): "Write off" with mandatory reason.

### Purchase (new)
Supplier select → add lines (medicine, batch no., expiry, qty, unit cost, sale price) → totals → paid amount → Save. A line can be created for a new batch only (existing batch top-ups use the same batch no. + expiry).

### Sale detail / invoice
Printable layout: pharmacy header, invoice no., date, items, totals, payment. "Print" and (Manager) "Void sale" with reason dialog. Voided invoices show a clear banner.

### Reports
Date-range picker, report type tabs (Sales, Profit, Stock valuation, Top sellers, Wastage), table + chart + "Export CSV".

### Admin
Users table (create, role, deactivate, reset password); Settings form (name, VAT %, discount limit); Audit log table with filters.

## 4. User journeys

**J1 Cashier — sell**
Login → POS opens → scan/search → items added → (optional discount) → choose payment → Complete → invoice preview → Print → cart clears.
*Error paths:* insufficient stock → inline message with available quantity; expired-only stock → "No sellable stock".

**J2 Manager — receive stock**
Purchases → New → pick supplier → add lines → Save → stock visible in Inventory immediately.

**J3 Manager — handle expiry**
Dashboard "Expiring in 30 days" → list → decide: keep selling / write off with reason → audit entry created.

**J4 Admin — set up**
Login → Settings → Import medicines (Excel) → add opening stock via a Purchase → create cashier accounts.

**J5 Recruiter — evaluate**
Login page → "Try demo: Manager" → dashboard with realistic data → try POS → open Reports.

## 5. Responsive strategy

- **Mobile-first CSS** with Tailwind breakpoints: `sm 640`, `md 768`, `lg 1024`, `xl 1280`.
- Sidebar → drawer below `lg`. Tables become card lists below `md` (key fields only), with horizontal scroll fallback for reports.
- POS: side-by-side at `lg+`, tabbed below.
- Touch targets ≥ 44 px; inputs use correct `inputmode` (numeric for quantity).
- Camera scan: rear camera by default on phones; permission prompt explained before request.
- Print stylesheet for invoices (hide navigation, 80 mm and A4 widths).

## 6. UX rules

1. Destructive/irreversible actions (void, write-off) require a reason and a confirm dialog.
2. Status colours: green = OK, amber = expiring/low, red = expired/out; always paired with a label.
3. Loading skeletons for tables; optimistic UI only for cart (never for stock).
4. Empty states explain the next action ("No medicines yet — import from Excel").
5. Errors are specific and human ("Only 12 left in stock").
6. Dates shown as `DD MMM YYYY`; currency `৳1,250.00`.
7. Light theme first; dark mode optional later.
8. Basic accessibility: labels, focus rings, `aria-live` for scan/add feedback, 4.5:1 contrast.
9. All UI strings live in one dictionary file (prepares Bangla support).
