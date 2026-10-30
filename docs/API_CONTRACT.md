# Souqly API

Base path `/api`. JSON in, JSON out; camelCase in JSON. Field names follow the course schema (`docs/schema.sql`):
product `title`, `sku`, `category` (string), `stockQty`; order `status` ∈ `pending|paid|fulfilled|shipped|delivered|cancelled|refunded`.

## Conventions
- Success: `{ "data": ..., "meta": { ... } }` (`meta` only for lists).
- Error: `{ "error": { "code": "SNAKE_CASE", "message": "human text", "details": ... } }`.
- Status codes: 200, 201 created, 204 no body, 400 validation (`VALIDATION_ERROR`), 401 not signed in,
  403 wrong role, 404 not found (also for another tenant's data — existence is never revealed), 409 conflict, 500.
- Lists use keyset pagination: `?limit=20&cursor=<opaque>` → `meta: { nextCursor }` (null at the end). Default 20, max 100.
- Money is returned as a 2-decimal string (`"149.90"`). Dates are ISO-8601 strings.

## Access levels
| Access | Meaning |
|---|---|
| public | no sign-in needed |
| customer | signed-in customer account |
| merchant | signed-in merchant; tenant and active store come from the session, never from the request |
| admin | signed-in platform admin |

## Platform
| Method | Path | Access | Response `data` |
|---|---|---|---|
| GET | /api/health | public | `{ mysql, redis, elasticsearch }` each `"up"|"down"` |
| GET | /api/session | public | `{ user: { id, name, role, tenantId, storeId, storeIds } | null }` |

## Auth (`/api/auth`)
| Method | Path | Access | Body | Response `data` / errors |
|---|---|---|---|---|
| POST | /register | public | `{ firstName, lastName, email, password, phone?, countryCode? }` | 201 `{ user }` · 409 `EMAIL_TAKEN` |
| POST | /login | public | `{ email, password }` | `{ user }` (sets cookie) · 401 `INVALID_CREDENTIALS` · 423 `ACCOUNT_LOCKED` · 403 `ACCOUNT_DISABLED` |
| POST | /logout | any | – | 204 |
| POST | /active-store | merchant | `{ storeId }` (must be in session `storeIds`) | `{ user }` · 404 otherwise |
| GET | /my-stores | merchant | – | `[{ id, name, slug, status }]` stores of the merchant's tenant |

## Admin (`/api/admin`) — admin only
| Method | Path | Query/Body | Response `data` |
|---|---|---|---|
| GET | /stores | `?status=&q=&limit=&cursor=` | `[{ id, name, slug, status, tenant: { id, name, plan }, createdAt }]` |
| PATCH | /stores/:storeId | `{ status: "active"|"suspended" }` | `{ id, status }` (upsert `souqly_app.store_settings`) |
| GET | /accounts | `?role=&q=&active=&limit=&cursor=` | `[{ id, firstName, lastName, email, role, tenantId, active, createdAt }]` |
| PATCH | /accounts/:accountId | `{ active: boolean }` | `{ id, active }` |
| GET | /stats | – | `{ stores: { active, suspended }, tenantsByPlan: { basic, pro, enterprise }, accounts: { customers, merchants, admins }, ordersToday }` |

## Catalogue (`/api/catalog`) — public
Only `is_active = 1` products of non-suspended stores.

| Method | Path | Query | Response `data` |
|---|---|---|---|
| GET | /products | `?category=&storeId=&limit=&cursor=` | `[ProductCard]` |
| GET | /products/:productId | – | `ProductDetail` · 404 if inactive or store suspended |
| GET | /categories | – | `[{ name, productCount }]` (cached in Redis 10 min) |
| GET | /stores | `?limit=&cursor=` | `[{ id, name, slug }]` |
| GET | /stores/:slug | – | `{ id, name, slug, currency, description, logoUrl }` · 404 if suspended |

`ProductCard = { id, title, price, currency, category, inStock, store: { id, name, slug } }`
`ProductDetail = ProductCard + { sku, stockQty }`  (no description/images in the course schema)

## Search (`/api/search`) — public
| Method | Path | Query | Response `data` |
|---|---|---|---|
| GET | / | `?q=&category=&storeId=&minPrice=&maxPrice=&page=1&size=20` | `[ProductCard]`, `meta: { total, page, size, suggestions: [string] }` |

`q` is required (1–100 chars). `minPrice`/`maxPrice` compare raw prices; currency conversion is out of scope.
`page × size` is limited to 10,000 (400 `PAGE_TOO_DEEP`). 503 `SEARCH_UNAVAILABLE` when Elasticsearch is down.

## Cart (`/api/cart`) — public (guests) and customers
Guests are identified by an HttpOnly `guest_cart` cookie. When a signed-in customer calls any cart endpoint
while a `guest_cart` cookie exists, the guest cart is merged and the cookie cleared.

| Method | Path | Body | Response `data` |
|---|---|---|---|
| GET | / | – | `Cart` |
| PUT | /items/:productId | `{ quantity }` (≥1, absolute value) | `Cart` · 404 product not found/inactive · 409 `INSUFFICIENT_STOCK` |
| POST | /items/:productId/increment | `{ quantity }` (positive increment, 1–65535) | `Cart` · 404 unavailable product · 409 `INSUFFICIENT_STOCK` or `CART_QUANTITY_LIMIT` |
| DELETE | /items/:productId | – | `Cart` |
| DELETE | / | – | 204 |

`Cart = { stores: [{ storeId, storeName, currency, items: [{ productId, title, price, quantity, lineTotal }], subtotal }], itemCount }`
(no grand total — stores may have different currencies)

## Orders (`/api/orders`) — customer
| Method | Path | Body/Query | Response `data` |
|---|---|---|---|
| POST | / | `{ storeId, shipping: { city, countryCode, phone } }` | 201 `Order` · 400 `CART_EMPTY_FOR_STORE` · 409 `INSUFFICIENT_STOCK` with `details: [{ productId, requested, available }]` |
| GET | /mine | `?status=&limit=&cursor=` | `[OrderSummary]` |
| GET | /:orderId | – | `Order` · 404 if not own |
| POST | /:orderId/cancel | – | `Order` · 409 `INVALID_STATUS` if not `pending` |

### Checkout idempotency

`POST /api/orders` requires an `Idempotency-Key` header: 1–128 characters
containing only letters, digits, `.`, `_`, `~`, or `-`. A missing or invalid
key returns 400 `VALIDATION_ERROR`.

Reuse the same key and checkout body when retrying the same attempt. Reusing
a key with different checkout details returns 409 `IDEMPOTENCY_KEY_CONFLICT`.
A concurrent checkout for the same account can return 409 `CHECKOUT_IN_PROGRESS`.

A successful response includes `meta: { cartCleanup }`:
- `cleaned`: purchased items were removed.
- `already_cleaned`: cleanup had already completed.
- `changed`: the cart changed since checkout; review it before ordering again.
- `unavailable`: cleanup information is unavailable; review the cart.

If cleanup fails after the order is saved, the API can return 503
`CART_CLEANUP_PENDING`. Retry with the same key and body.

`OrderSummary = { id, orderNumber, store: { id, name }, status, currency, total, itemCount, createdAt }`
`Order = OrderSummary + { subtotal, shippingFee, discount, items: [{ productId, title, unitPrice, quantity, lineTotal }], shipping: { city, country }, payment: { provider, status } | null }`

## Merchant (`/api/merchant`) — merchant
Everything is scoped to the session's tenant and active store.

| Method | Path | Body/Query | Response `data` |
|---|---|---|---|
| GET | /store | – | `{ id, name, slug, currency, status, description, logoUrl, contactEmail, contactPhone }` |
| PUT | /store | `{ name, description, logoUrl, contactEmail, contactPhone }` | same (name → `stores`, rest → `souqly_app.store_settings`) |
| GET | /products | `?q=&category=&active=&limit=&cursor=` | `[{ id, sku, title, category, price, stockQty, active }]` |
| POST | /products | `{ sku, title, category, price, stockQty }` | 201 product · 409 `SKU_TAKEN` |
| PUT | /products/:productId | `{ sku, title, category, price }` | product · 404 if other store · 409 `SKU_TAKEN` |
| PATCH | /products/:productId/active | `{ active }` | `{ id, active }` |
| PATCH | /products/:productId/stock | `{ stockQty }` (≥0) | `{ id, stockQty }` |
| GET | /inventory/low-stock | `?threshold=5` | `[{ id, sku, title, stockQty }]` |
| GET | /orders | `?status=&limit=&cursor=` | `[OrderSummary + customer: { id, name, email }]` |
| GET | /orders/:orderId | – | `Order + customer` |
| PATCH | /orders/:orderId/status | `{ status }` | `{ id, status }` · 409 `INVALID_TRANSITION` |
| GET | /sales | `?period=day|week|month&anchor=YYYY-MM-DD` | `{ currency, revenue, orderCount, avgOrderValue, byStatus: {status: count}, topProducts: [{ id, title, quantity, revenue }], series: [{ date, revenue, orders }] }` |

`anchor` defaults to today; the course dataset ends on `2026-09-12`.
Revenue counts statuses `paid, fulfilled, shipped, delivered` (`REVENUE_STATUSES` in `server/src/core/orderStatus.js`).


### Atomic cart increments

POST /api/cart/items/:productId/increment adds quantity to the current
quantity atomically in Redis. PUT continues to set an absolute quantity.
The resulting quantity must not exceed 65535 or the stock read from MySQL.
Adding to a cart does not reserve stock; checkout validates it again.

Successful mutations refresh the cart TTL, revision and guest cookie.
Increment requests are not idempotent: do not automatically retry after
an unknown network outcome; read the cart first.
