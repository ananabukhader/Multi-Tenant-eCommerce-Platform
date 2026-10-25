# API Contract (source of truth)

Build the frontend against this contract even before the backend exists (mock the response),
and build the backend exactly to it. Changing it = agree in the group chat + update this file in the PR.
All responses follow `docs/CONVENTIONS.md` (`{ data, meta }` / `{ error }`).
Field names follow the REAL schema (see `docs/SCHEMA_NOTES.md`): product `title`, `sku`, `category` (string),
`stockQty`; order `status` ∈ `pending|paid|fulfilled|shipped|delivered|cancelled|refunded`.

Legend: 🌐 public · 👤 customer · 🏪 merchant (tenant + active store from session) · 🛡 admin

## Core (already implemented)
| Method | Path | Auth | Response `data` |
|---|---|---|---|
| GET | /api/health | 🌐 | `{ mysql, redis, elasticsearch }` each `"up"|"down"` |
| GET | /api/session | 🌐 | `{ user: { id, name, role, tenantId, storeId, storeIds } | null }` |

## Auth — YAMAN (`/api/auth`)
| Method | Path | Auth | Body | Response `data` / errors |
|---|---|---|---|---|
| POST | /register | 🌐 | `{ firstName, lastName, email, password, phone?, countryCode? }` | 201 `{ user }` · 409 `EMAIL_TAKEN` |
| POST | /login | 🌐 | `{ email, password }` | `{ user }` (sets cookie) · 401 `INVALID_CREDENTIALS` · 423 `ACCOUNT_LOCKED` · 403 `ACCOUNT_DISABLED` |
| POST | /logout | any | – | 204 |
| POST | /active-store | 🏪 | `{ storeId }` (must be in session `storeIds`) | `{ user }` · 404 otherwise |
| GET | /my-stores | 🏪 | – | `[{ id, name, slug, status }]` stores of the merchant's tenant |

## Admin — YAMAN (`/api/admin`) 🛡
| Method | Path | Query/Body | Response `data` |
|---|---|---|---|
| GET | /stores | `?status=&q=&limit=&cursor=` | `[{ id, name, slug, status, tenant: { id, name, plan }, createdAt }]` |
| PATCH | /stores/:storeId | `{ status: "active"|"suspended" }` | `{ id, status }` (upsert `souqly_app.store_settings`) |
| GET | /accounts | `?role=&q=&active=&limit=&cursor=` | `[{ id, firstName, lastName, email, role, tenantId, active, createdAt }]` |
| PATCH | /accounts/:accountId | `{ active: boolean }` | `{ id, active }` |
| GET | /stats | – | `{ stores: { active, suspended }, tenantsByPlan: { basic, pro, enterprise }, accounts: { customers, merchants, admins }, ordersToday }` |

## Catalogue — ANAN (`/api/catalog`) 🌐 (only `is_active = 1` products of non-suspended stores)
| Method | Path | Query | Response `data` |
|---|---|---|---|
| GET | /products | `?category=&storeId=&limit=&cursor=` | `[ProductCard]` |
| GET | /products/:productId | – | `ProductDetail` · 404 if inactive or store suspended |
| GET | /categories | – | `[{ name, productCount }]` (cache in Redis 10 min) |
| GET | /stores | `?limit=&cursor=` | `[{ id, name, slug }]` |
| GET | /stores/:slug | – | `{ id, name, slug, currency, description, logoUrl }` · 404 if suspended |

`ProductCard = { id, title, price, currency, category, inStock, store: { id, name, slug } }`
`ProductDetail = ProductCard + { sku, stockQty }`  (no description/images in course schema)

## Search — ANAN (`/api/search`) 🌐
| GET | / | `?q=&category=&storeId=&minPrice=&maxPrice=&page=1&size=20` | `[ProductCard]`, `meta: { total, page, size, suggestions: [string] }` |

## Cart — AMAL (`/api/cart`) 🌐 guests + 👤 customers
Guests are identified by an HttpOnly `guest_cart` cookie (set by the cart module). When a signed-in
customer calls any cart endpoint while a `guest_cart` cookie exists, the guest cart is merged and the cookie cleared.
| Method | Path | Body | Response `data` |
|---|---|---|---|
| GET | / | – | `Cart` |
| PUT | /items/:productId | `{ quantity }` (≥1, absolute value) | `Cart` · 404 product not found/inactive · 409 `INSUFFICIENT_STOCK` |
| DELETE | /items/:productId | – | `Cart` |
| DELETE | / | – | 204 |

`Cart = { stores: [{ storeId, storeName, currency, items: [{ productId, title, price, quantity, lineTotal }], subtotal }], itemCount }`
(no grand total — stores may have different currencies)

## Orders — AMAL (`/api/orders`) 👤
| Method | Path | Body/Query | Response `data` |
|---|---|---|---|
| POST | / | `{ storeId, shipping: { city, countryCode, phone } }` | 201 `Order` · 400 `CART_EMPTY_FOR_STORE` · 409 `INSUFFICIENT_STOCK` with `details: [{ productId, requested, available }]` |
| GET | /mine | `?status=&limit=&cursor=` | `[OrderSummary]` |
| GET | /:orderId | – | `Order` · 404 if not own |
| POST | /:orderId/cancel | – | `Order` · 409 `INVALID_STATUS` if not `pending` |

`OrderSummary = { id, orderNumber, store: { id, name }, status, currency, total, itemCount, createdAt }`
`Order = OrderSummary + { subtotal, shippingFee, discount, items: [{ productId, title, unitPrice, quantity, lineTotal }], shipping: { city, country }, payment: { provider, status } | null }`

## Merchant — NOOR (`/api/merchant`) 🏪 (everything scoped to `req.tenantId` + `req.storeId`)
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

`anchor` defaults to today; for the demo use `2026-09-12` (course data ends there).
Revenue counts statuses `paid, fulfilled, shipped, delivered` (`REVENUE_STATUSES` in core).
