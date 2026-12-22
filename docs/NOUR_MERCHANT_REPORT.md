# Merchant dashboard report (Nour, Group 09 – Souqly)

Scope: UC-10 Store profile, UC-11 Products, UC-12 Inventory, UC-13 Orders, UC-14 Sales dashboard.
Code: `server/src/modules/merchant/`, `client/src/features/merchant/`, `postman/nour.postman_collection.json`.

All measurements below were taken on my laptop (MySQL 8.4, WSL2, 7.7 GB RAM, InnoDB buffer pool 1 GB) on
`shopdb` (scale 0.2: 1.2M orders).

## 1. What was built

| Use case | Endpoints | Notes |
|---|---|---|
| UC-10 Store profile | `GET/PUT /api/merchant/store` | `name` updates `stores`; description, logo and contacts are upserted into `souqly_app.store_settings` |
| UC-11 Products | `GET/POST /products`, `PUT /products/:id`, `PATCH /products/:id/active` | keyset pagination on `id`; duplicate SKU returns 409 `SKU_TAKEN`; products are deactivated, never deleted (`order_items` reference them) |
| UC-12 Inventory | `PATCH /products/:id/stock`, `GET /inventory/low-stock` | stock can never be negative |
| UC-13 Orders | `GET /orders`, `GET /orders/:id`, `PATCH /orders/:id/status` | status changes run in one transaction with `SELECT ... FOR UPDATE` |
| UC-14 Sales | `GET /sales?period=day\|week\|month\|year&anchor=YYYY-MM-DD` | revenue, order count, average order value, status breakdown, top 5 products, daily series (summed per month for `year`), all computed in SQL and cached in Redis |

The React dashboard (`/merchant`) has four tabs (store, products, orders, sales). It reuses the storefront's colours and fonts.

## 2. Tenant isolation

- `req.tenantId` and `req.storeId` come only from the session (`requireMerchant`). Values in the body or query are ignored.
- Every query filters by both: `WHERE tenant_id = ? AND store_id = ?`. Children are scoped by `tenant_id` as well (`order_items`, `payments`).
- A resource of another tenant returns **404**, not 403, so its existence is not revealed.
- Checked for the store, products (stock) and orders: tenant 2 asking for store 1 data gets `404 NOT_FOUND` with no data.
- A merchant with two stores (`merchant1@souqly.test`: stores 1 and 181) was tested through the store switcher: after switching, the profile and the orders (`S181-...`) belong to store 181 only.

## 3. Order status changes (transaction)

Allowed transitions (`core/orderStatus.js`): `pending → paid → fulfilled → shipped → delivered`; cancel from `pending` or `paid`. `delivered`, `cancelled` and `refunded` are final.

In one transaction: lock the row (`FOR UPDATE`), check the transition, update `status` and `updated_at`, then
- on `delivered`: capture the authorized `cod` payment;
- on `cancelled`: add the item quantities back to `products.stock_qty` and delete the authorized `cod` payment.

`stock.changed` events are emitted **after** the commit, so a rollback never notifies other modules.

Verified:
- `pending → delivered` and `delivered → pending` are rejected with 409 `INVALID_TRANSITION`.
- The full chain `pending → paid → fulfilled → shipped → delivered` works.
- Cancelling an order restored stock: product 74 went 0 → 1 and product 420 went 530 → 531.

**Payment capture verified:** the orders used in the tests above are course data and have no `cod` payment row, so this was checked separately with a real order. A customer account placed an order through the storefront checkout (order 1200001, cash on delivery, 274.83 ILS): the database showed `pending` with a `cod` payment `authorized`. As the merchant I moved it through `paid → fulfilled → shipped → delivered`; afterwards the database showed `delivered` and the `cod` payment `captured` with the same amount.

## 4. Correctness of the sales numbers

Store 1, period `month`, anchor 2026-09-12 (window 2026-08-14 to 2026-09-12). The API returned 6,650 orders and revenue 1,059,709.62. An independent SQL query over `shopdb.orders` (same window, statuses `paid`, `fulfilled`, `shipped`, `delivered`) returned the same two numbers.

Money is summed in cents (integers) in the service to avoid rounding errors.

## 5. Performance

### 5.1 Measured timings (store 1 = 144,061 orders, store 200 = 106 orders)

| Request | Time |
|---|---|
| Sales, store 1, MySQL cold, no cache | 1.089 s |
| Sales, store 1, MySQL warm, no cache | 0.584 s |
| Sales, store 1, Redis hit | 0.0038 s |
| Sales, store 200, no cache | 0.0139 s |
| Order list, store 1 (`status=pending`, limit 2, keyset) | 0.068 s |

The page time is dominated by reading all orders of the store, so it grows with the store size (store 200 is about 40 to 80 times faster than store 1).

### 5.2 EXPLAIN ANALYZE on `shopdb` (store 1, same window)

Existing indexes only give `orders(store_id)`, so the date range cannot be used.

**a) Totals per status** (total 224 ms): `Index lookup on orders using fk_orders_store (store_id=1)` read **144,061 rows**; the date filter then kept 7,501 (about 5%).

**b) Top products** (total 442 ms):
- reading `orders` through `fk_orders_store`: 144,061 rows, **328 ms (about 74% of the query)**; after the date and status filter 6,652 rows remain;
- join with `order_items` through `fk_items_order`: about 50 ms;
- join with `products` by primary key (16,052 lookups): about 24 ms;
- aggregation and sort: about 17 ms.

The joined tables are fine because they have suitable indexes. The cost is the scan of the store's orders. The daily series query was not measured with EXPLAIN, but it starts with the same read.

### 5.3 Mitigation without touching the schema: Redis cache

Key `sales:{tenantId}:{storeId}:{period}:{anchor}`, TTL 300 s. A hit costs about 4 ms instead of 0.6 to 1.1 s. If Redis is down, the service computes the result normally.

Trade-offs:
- the first request for each key is still slow (the cache does not remove the cost, only repeats of it);
- numbers can be up to 5 minutes old. We saw this effect: after one order moved from `pending` to `paid`, the month revenue went from 1,059,709.62 (6,650 orders) to 1,059,831.93 (6,651 orders), a difference of exactly that order's total (122.31).

### 5.4 The index I would add (not applied)

```sql
CREATE INDEX ix_orders_store_created ON orders (store_id, created_at, status, total);
```

Course tables and indexes must not be changed in `shopdb`, so this is **not applied there**. It will be my migration (`db/migrations/1xx_nour_...`) when the instructor allows indexes.

To get a real "after" number I tested it on a **temporary copy** of `orders` (same 1.2M rows, same original indexes), then dropped the copy. Query (a):

| | Before | After |
|---|---|---|
| Access | index lookup on `fk_orders_store` | index range scan on the new index |
| Rows read from `orders` | 144,061 | 7,501 |
| Read time | 260 ms | 23.7 ms |
| Total time | 275 ms | 31.2 ms |

About 9 times faster and about 19 times fewer rows read. `status` and `total` are in the index, so the query is answered from the index without visiting the table.

Limits of this experiment: one run per case; timings vary between runs (the same query took 224 ms on `shopdb` and 275 ms on the identical copy), so "9x" is approximate; only query (a) was repeated, though (b) and the daily series start with the same read and should benefit.

### 5.5 Other design choices for speed

- Order list uses **keyset pagination on `id`** (ids grow with time), not `created_at`, because there is no `(store_id, created_at)` index and sorting 144k rows would be done in memory. It uses `fk_orders_store`.
- Product lists are small (about 60 products per store), so filtering by title prefix and category is a cheap scan of one store.
- `events` has only a primary key, so the merchant dashboard never queries it.

## 6. Testing

- Manual checks with `curl` for every endpoint, including the negative cases (duplicate SKU, wrong tenant, invalid transition).
- Postman collection `postman/nour.postman_collection.json`: 22 requests with test scripts. Run with Newman against the local API: **22 requests, 43 assertions, 0 failed**, average response 72 ms, slowest 1.2 s (the cold `period=year` request).
- Browser: real login (`merchant1@souqly.test`), all four tabs, product create / edit / stock / deactivate, order status changes and cancellation with a confirmation dialog, store switch between stores 1 and 181.

Most API checks used the development header `X-Dev-User`; the real login was tested through the UI.

## 7. Limitations and what was not done

- The new index was tested only on a copy, not on `shopdb`.
- The merchant module does not use Elasticsearch or Kibana; it emits `product.changed` and `stock.changed` events for the search and catalogue modules.
- No product images and no product description (the course schema has none).
- The sales window is defined as the last N days ending on the chosen date, N = 1, 7 or 30. For `year` the window is the 12 months ending on the chosen date (anchor minus one year, plus one day) and the daily series is summed per calendar month, so the chart has at most 13 bars and the first and last month can be partial.

## 8. Next steps

1. When indexes are allowed, add the migration from 5.4 and repeat the three sales queries with EXPLAIN ANALYZE on `shopdb`.

## Addendum: period=year

The final plan asks for a dashboard over "30 days and 12 months", so `GET /api/merchant/sales?period=year` was added. It returns the 12 months ending on the anchor day, with the series summed per month (`seriesUnit` is `month`; for the other periods it is `day`). The React page has a "Year (12 months)" option. The Postman collection has a "Sales: year" request, and the old "bad period" request now sends `period=decade`.

Measured on the lab data (1.2M orders; GET /api/merchant/sales through the API, 10 runs each, a different anchor per call so every call is a cache miss; script `scripts/perf/dashboard-timings.mjs`, evidence `docs/evidence/final/speed/dashboard-lab.txt`):

| Store | Period | Cache miss p50 / p95 | Cache hit p95 |
|---|---|---|---|
| 1 (largest, 144,062 orders) | month | 91 / 102 ms | 2.1 ms |
| 1 | year | 1,321 / 1,393 ms | 2.1 ms |
| 200 (small) | year | 4.6 / 6.3 ms | 2.1 ms |

The year view of the largest store is the heaviest call. The top-products query was the cause: the first version joined `products` for every order line (about 180,000 lines for a year of store 1). Grouping by `product_id` alone and joining `products` only for the 5 winners cut that query from 1,886 ms to 1,215 ms (EXPLAIN ANALYZE) with identical results, and the year cache-miss p95 from 1,907 ms to 1,393 ms. No index was added. Forcing `ix_orders_store_time` gave a further 9% and was not used, because the query would fail if the index were missing; on this lab data, dropping the `tenant_id` filter on `orders` gave no gain; on the full data it mattered, see the second addendum.

Limits: these numbers are from the lab data on one laptop and vary from run to run. They were measured on the full data afterwards, see the second addendum.

## Addendum 2: period=year on the full data

Anan ran `scripts/perf/dashboard-timings.mjs` on the demo laptop (full data, 4.2 million orders, MySQL 8.4.13, buffer pool 6 GB, 20 logical CPUs; 10 runs per case, a different anchor per call so every call is a cache miss). Evidence: `docs/evidence/final/speed/dashboard.txt`.

**First run:** one case was above the 2 s target: store 1, `period=year`, cache miss, p50 2,261 ms and p95 2,701 ms. Everything else was fast.

**Cause** (read-only `EXPLAIN ANALYZE`, store 1, a window with 295,107 orders): with `orders.tenant_id = ?` in the WHERE clause the optimizer ignored `ix_orders_store_time`, because `tenant_id` is not in that index. It read all 504,134 orders of the store through `fk_orders_store` and took every row from the table: `statusTotals` 848 ms, `dailySeries` 801 ms, `topProducts` 2,442 ms. The three queries run in parallel, so the endpoint takes about as long as the slowest one. On the lab data (1.2M orders) the optimizer chose differently and the problem did not show.

**Fix** (pull request 40): the three queries start from the store row (`FROM stores s JOIN orders o ON o.store_id = s.id WHERE s.id = ? AND s.tenant_id = ? ...`). The tenant check stays inside the statement and `store_id` is a constant for the optimizer, so `ix_orders_store_time` is read as a covering range scan. `EXPLAIN ANALYZE` on the full data: `statusTotals` 210 ms, `dailySeries` 225 ms, `topProducts` 1,347 ms. No schema change and no migration. Removing `tenant_id` from the SQL would have been similar (`topProducts` 1,466 ms) but was rejected to keep the tenant in every query. The same change put the tenant in the Redis key (`sales:{tenantId}:{storeId}:{period}:{anchor}`): the cache used to be read before the store was checked, so a forged tenant with another tenant's store id could be served from it (only possible with the `DEV_AUTH` header; real sessions always pair the two).

**Result after the fix** (full data, cache miss):

| Store | Period | Before p50 / p95 | After p50 / p95 |
|---|---|---|---|
| 1 | year | 2,261 / 2,701 ms | 1,467 / 1,586 ms |
| 1 | month | 196 / 232 ms | 152 / 169 ms |
| 200 | year | 7.7 / 9.1 ms | below 5 ms (p95 4.6 ms) |

Every cache hit is 1.7 ms or less at p95, and every call is below 2,000 ms, cache miss included. On the lab data the year view of store 1 went from p50 1,321 ms and p95 1,393 ms to p50 508 ms and p95 778 ms with the same change.

**What is left:** the largest remaining cost is the join with `order_items` (about 640,000 rows through `fk_items_order`, roughly one second). An index covering `order_items (order_id, product_id, quantity, line_total)` would remove most of it. It was not added: it costs extra writes on every checkout and the target is already met. The condition `oi.tenant_id = s.tenant_id` in `topProducts` costs about 70 ms (1,420 ms against 1,347 ms without it, one pair of runs) and was kept. The margin to the 2 s target is about 0.4 s at p95, so a busier machine could shrink it; the cache (300 s) keeps repeated views at a few milliseconds. The row counts in the evidence header are estimates (for example 4,347,740 orders against about 4,200,000 real).
