# DATABASE_DESIGN.md

**Database:** PostgreSQL 16 · **ORM:** Prisma · **Naming:** snake_case tables/columns
**Conventions:** `id` is `UUID` (default `gen_random_uuid()`); every table has `created_at`/`updated_at` (`TIMESTAMPTZ`); money is `NUMERIC(12,2)`; every business table has `pharmacy_id` (FK → `pharmacies.id`).

## 1. ER diagram

```mermaid
erDiagram
  pharmacies ||--o{ users : has
  pharmacies ||--o{ medicines : owns
  pharmacies ||--o{ suppliers : has
  pharmacies ||--o{ sales : records
  pharmacies ||--o{ purchases : records
  categories ||--o{ medicines : groups
  medicines ||--o{ batches : "stocked as"
  suppliers ||--o{ purchases : supplies
  purchases ||--o{ purchase_items : contains
  batches ||--o{ purchase_items : "created by"
  users ||--o{ sales : "sold by"
  sales ||--o{ sale_items : contains
  batches ||--o{ sale_items : "deducted from"
  batches ||--o{ stock_movements : "history of"
  users ||--o{ stock_movements : "made by"
  users ||--o{ audit_logs : "performed by"
  pharmacies ||--o{ invoice_counters : numbers
```

## 2. Tables

### pharmacies
| Column | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| name | VARCHAR(150) | NOT NULL |
| address | TEXT | |
| phone | VARCHAR(30) | |
| vat_percent | NUMERIC(5,2) | NOT NULL DEFAULT 0 |
| cashier_max_discount_percent | NUMERIC(5,2) | NOT NULL DEFAULT 10 |
| low_stock_default | INT | NOT NULL DEFAULT 10 |
| currency | CHAR(3) | NOT NULL DEFAULT 'BDT' |

### users
| Column | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| pharmacy_id | UUID | FK → pharmacies, NOT NULL |
| name | VARCHAR(100) | NOT NULL |
| email | VARCHAR(255) | NOT NULL, UNIQUE (case-insensitive: store lowercase) |
| password_hash | VARCHAR(255) | NOT NULL |
| role | ENUM('ADMIN','MANAGER','CASHIER') | NOT NULL |
| is_active | BOOLEAN | NOT NULL DEFAULT true |
| token_version | INT | NOT NULL DEFAULT 0 (increment to revoke sessions) |
| failed_login_count | INT | NOT NULL DEFAULT 0 |
| locked_until | TIMESTAMPTZ | |
| last_login_at | TIMESTAMPTZ | |

### categories
| Column | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| pharmacy_id | UUID | FK, NOT NULL |
| name | VARCHAR(100) | NOT NULL, UNIQUE (pharmacy_id, name) |

### medicines
| Column | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| pharmacy_id | UUID | FK, NOT NULL |
| category_id | UUID | FK → categories, NULL allowed |
| brand_name | VARCHAR(150) | NOT NULL |
| generic_name | VARCHAR(150) | NOT NULL |
| manufacturer | VARCHAR(150) | |
| strength | VARCHAR(50) | e.g. "500 mg" |
| dosage_form | ENUM('TABLET','CAPSULE','SYRUP','INJECTION','OINTMENT','DROP','OTHER') | NOT NULL |
| barcode | VARCHAR(64) | UNIQUE (pharmacy_id, barcode) where not null |
| pack_size | INT | NOT NULL DEFAULT 1 (pieces per strip/box, display only) |
| reorder_level | INT | NOT NULL DEFAULT 10 |
| is_controlled | BOOLEAN | NOT NULL DEFAULT false (reserved for later) |
| is_active | BOOLEAN | NOT NULL DEFAULT true |

Unique: `(pharmacy_id, brand_name, strength, dosage_form)`.
Indexes: `pg_trgm` GIN on `brand_name`, `generic_name`; B-tree on `barcode`.

### suppliers
| Column | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| pharmacy_id | UUID | FK, NOT NULL |
| name | VARCHAR(150) | NOT NULL |
| phone | VARCHAR(30) | |
| address | TEXT | |
| is_active | BOOLEAN | NOT NULL DEFAULT true |

### batches
| Column | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| pharmacy_id | UUID | FK, NOT NULL |
| medicine_id | UUID | FK → medicines, NOT NULL |
| batch_no | VARCHAR(60) | NOT NULL |
| expiry_date | DATE | NOT NULL |
| purchase_price | NUMERIC(12,2) | NOT NULL, ≥ 0 (per piece) |
| sale_price | NUMERIC(12,2) | NOT NULL, ≥ 0 (per piece) |
| quantity | INT | NOT NULL, **CHECK (quantity >= 0)** |

Unique: `(medicine_id, batch_no, expiry_date)`.
Indexes: `(medicine_id, expiry_date)` partial where `quantity > 0` (for FEFO); `(expiry_date)` (for alerts).

### purchases
| Column | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| pharmacy_id | UUID | FK |
| supplier_id | UUID | FK → suppliers, NOT NULL |
| supplier_invoice_no | VARCHAR(60) | |
| purchase_date | DATE | NOT NULL |
| total_amount | NUMERIC(12,2) | NOT NULL |
| paid_amount | NUMERIC(12,2) | NOT NULL DEFAULT 0 |
| created_by | UUID | FK → users |

### purchase_items
| Column | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| purchase_id | UUID | FK → purchases ON DELETE CASCADE |
| batch_id | UUID | FK → batches |
| quantity | INT | NOT NULL, > 0 |
| unit_cost | NUMERIC(12,2) | NOT NULL |

### sales
| Column | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| pharmacy_id | UUID | FK |
| invoice_no | VARCHAR(30) | NOT NULL, UNIQUE (pharmacy_id, invoice_no) |
| sold_by | UUID | FK → users, NOT NULL |
| subtotal | NUMERIC(12,2) | NOT NULL |
| discount_amount | NUMERIC(12,2) | NOT NULL DEFAULT 0 |
| vat_amount | NUMERIC(12,2) | NOT NULL DEFAULT 0 |
| total | NUMERIC(12,2) | NOT NULL |
| payment_method | ENUM('CASH','BKASH','NAGAD','CARD') | NOT NULL |
| amount_received | NUMERIC(12,2) | (for change calculation) |
| status | ENUM('COMPLETED','VOIDED') | NOT NULL DEFAULT 'COMPLETED' |
| voided_by | UUID | FK → users |
| voided_at | TIMESTAMPTZ | |
| void_reason | TEXT | |
| sold_at | TIMESTAMPTZ | NOT NULL DEFAULT now() |

### sale_items
| Column | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| sale_id | UUID | FK → sales ON DELETE CASCADE |
| batch_id | UUID | FK → batches |
| medicine_id | UUID | FK → medicines (denormalised for fast reports) |
| quantity | INT | NOT NULL, > 0 |
| unit_price | NUMERIC(12,2) | NOT NULL (copied from batch at sale time) |
| unit_cost | NUMERIC(12,2) | NOT NULL (copied, used for profit) |
| line_total | NUMERIC(12,2) | NOT NULL |

### stock_movements (append-only)
| Column | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| pharmacy_id | UUID | FK |
| batch_id | UUID | FK → batches, NOT NULL |
| type | ENUM('PURCHASE','SALE','SALE_VOID','ADJUSTMENT','EXPIRED_WRITEOFF','OPENING_STOCK') | NOT NULL |
| quantity_change | INT | NOT NULL (negative = out), ≠ 0 |
| reason | TEXT | required for ADJUSTMENT / WRITEOFF |
| reference_type | VARCHAR(30) | 'sale', 'purchase', … |
| reference_id | UUID | |
| user_id | UUID | FK → users |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() |

Rule: no UPDATE/DELETE on this table (enforced in code and with a DB rule/trigger).

### invoice_counters
| Column | Type | Constraints |
|---|---|---|
| pharmacy_id | UUID | PK, FK |
| year | INT | PK part |
| last_number | INT | NOT NULL |

Invoice format: `INV-2026-000123`.

### audit_logs
| Column | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| pharmacy_id | UUID | FK |
| user_id | UUID | FK, NULL for failed login |
| action | VARCHAR(60) | e.g. `LOGIN_FAILED`, `SALE_VOIDED` |
| entity_type | VARCHAR(40) | |
| entity_id | UUID | |
| metadata | JSONB | before/after, IP (truncated) |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() |

## 3. Relationship summary

- Pharmacy 1—N Users, Medicines, Suppliers, Batches, Sales, Purchases
- Category 1—N Medicines
- **Medicine 1—N Batches** (stock lives on batches)
- Supplier 1—N Purchases; Purchase 1—N PurchaseItems; PurchaseItem N—1 Batch
- Sale 1—N SaleItems; SaleItem N—1 Batch (one sale line may be split across several batches)
- Batch 1—N StockMovements (ledger)

## 4. Derived data (computed, never stored)

| Value | Query idea |
|---|---|
| Medicine stock | `SUM(quantity) FROM batches WHERE medicine_id=? AND expiry_date >= CURRENT_DATE` |
| Expired | `expiry_date < CURRENT_DATE AND quantity > 0` |
| Expiring in N days | `expiry_date BETWEEN CURRENT_DATE AND CURRENT_DATE + N` |
| Low stock | medicine stock ≤ `reorder_level` and > 0 |
| Profit | `SUM((unit_price − unit_cost) × quantity)` over COMPLETED sales |

## 5. Integrity rules

1. `CHECK (quantity >= 0)` on `batches` is the last line of defence against negative stock.
2. `batches.quantity` always equals `SUM(stock_movements.quantity_change)` for that batch (verified by a test and an admin "consistency check" action).
3. Foreign keys use `ON DELETE RESTRICT` except `*_items → parent` (CASCADE).
4. Nothing with history is deleted — use `is_active` / `status`.
5. Timestamps UTC; the UI shows Asia/Dhaka.

## 6. Seed data

Roles' demo users (`admin@demo`, `manager@demo`, `cashier@demo`), ~150 fake medicines, ~400 batches including some expired and some expiring soon, 3 suppliers, ~100 historical sales.
