# Schema notes — REAL course schema (from DB102 evidence, kit commit 34935f0)

Full column list: `docs/schema.sql`. This file = decisions every member must follow.

## 1. Databases on every machine
| DB | What | Use it for |
|---|---|---|
| `shopdb` | course data, scale 0.2 (1.2M orders, 8.8M events) | **daily development** (`MYSQL_DATABASE=shopdb`) |
| `shopdb_full` | full scale (~50M orders + events) | performance tests / EXPLAIN for the report |
| `souqly_app` | **our** extension tables (`db/migrations/`) | accounts, store status/profile |

Everyone runs the course kit locally with **seed 42** → identical data on all 4 laptops, so ids
(store 1, product 15, …) mean the same thing for everyone. No shared server is needed to work.

The app connects as user **`app`**, which has only `SELECT, INSERT, UPDATE, DELETE`. It cannot create
tables or indexes. Migrations are run by hand with the admin user (`db102`).

## 2. Hard rules
- **Never alter course tables or add indexes to `shopdb`** (the kit's verify checks "indexes are exactly the
  ones in sql/schema.sql"). Indexing is very likely a later course assignment — when the instructor allows it,
  add `db/migrations/1xx_<owner>_<desc>.sql`. Until then: write queries that use the existing indexes and
  record slow ones (EXPLAIN + time) for the report.
- Our extra data goes ONLY in `souqly_app` (cross-database joins work: `JOIN souqly_app.store_settings ss ON ss.store_id = s.id`).
- **Tenant isolation**: every course table has `tenant_id`. Merchant queries filter by **both**
  `tenant_id = ? AND store_id = ?` (values from the session, never the request).

## 3. Concept mapping (placeholders in older docs → real names)
| Concept | Real | Notes |
|---|---|---|
| Tenant (merchant company) | `tenants` (180) | one tenant can own several stores (200 stores) |
| Store | `stores` (id, tenant_id, name, slug, currency) | status/profile → `souqly_app.store_settings` |
| Merchant login | `souqly_app.accounts` role=merchant, `tenant_id` | manages all stores of its tenant, one "active store" at a time |
| Customer login | `souqly_app.accounts` role=customer | |
| Customer per store | `customers` UNIQUE(store_id, email) | created lazily at checkout, linked in `souqly_app.account_customers` |
| Admin | `souqly_app.accounts` role=admin | |
| Product name | `products.title` | no description, no images in schema → out of scope (placeholder image in UI) |
| Category | `products.category` VARCHAR | no categories table → `SELECT DISTINCT category`; use the string as the id |
| Stock | `products.stock_qty` (INT, signed!) | never let it go < 0 |
| Active product | `products.is_active` | |
| Order status | `pending, paid, fulfilled, shipped, delivered, cancelled, refunded` | see `core/orderStatus.js` |
| Shipping address | `orders.shipping_city`, `orders.shipping_country` | phone saved on the `customers` row |
| Payment | `payments` provider=`cod` | see §5 |
| Behaviour events | `events` (8.8M, PK only) | written by `core/track.js` (optional, P3) |

## 4. Order lifecycle (real enum)
```
pending ──merchant──► paid ──► fulfilled ──► shipped ──► delivered
   └──customer or merchant──► cancelled        (refunded: existing data only, read-only for us)
```
For cash-on-delivery, `paid` means "merchant confirmed the order".

## 5. Writing an order (all inside ONE transaction — Amal)
- `orders`: tenant_id & currency from the store, `order_number` = `SQ-<storeId>-<yyMMddHHmmss>-<4 rand>` (≤ 24 chars),
  status `pending`, channel `web`, subtotal = Σ line_total (DB prices), shipping_fee `0.00`, discount `0.00`,
  total = subtotal, item_count = Σ quantity, shipping_city/country from the form, created_at = updated_at = NOW().
- `order_items`: tenant_id, unit_price from `products.price`, line_total = unit_price × quantity.
- `payments`: provider `cod`, status `authorized`, amount = total, currency. On `delivered` → `captured`
  (Noor). On cancel → delete that authorized cod payment row in the same transaction (Amal / Noor).
- `customers`: `INSERT … ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)` on (store_id, email), then link in
  `souqly_app.account_customers`.
- Always set `updated_at = NOW()` when changing order status.

## 6. Existing indexes you can rely on (and the traps)
`orders(store_id)`, `orders(customer_id)`, `order_items(order_id)`, `order_items(product_id)`, `payments(order_id)`,
`products(store_id, sku)`, `customers(store_id, email)`, `stores(slug)`, `stores(tenant_id)`.
- `events` has **no** index except PK → any filter on events scans 8.8M rows (44M on full). Avoid in live pages.
- Orders by store + date has no composite index → store 1 (144k orders in shopdb) sorts in memory.
  Keyset on `id` instead of `created_at` (ids increase with time): `WHERE store_id = ? AND id < ? ORDER BY id DESC LIMIT ?`.
- Customer order history: via `customer_id IN (ids from account_customers)` → uses `orders(customer_id)`.
- Products are small (12k): fine to scan per store.
