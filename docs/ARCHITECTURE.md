# Architecture

## 1. Big picture
```
React SPA (client/)  ──REST/JSON──►  Express API (server/)  ──► MySQL 8.4  (system of record)
  features/<area>/                     core/ (shared)          ──► Redis 7    (sessions sess:*, carts cart:*)
                                       modules/<area>/         ──► Elasticsearch (products index, souqly-logs-*)
                                                                        └──► Kibana dashboards
```
- **MySQL is the single source of truth.** Elasticsearch is always rebuildable from MySQL.
- **Redis** holds only volatile data (sessions, carts). Losing it must never lose an order.
- **Multi-tenancy**: shared DB, shared schema. `tenant_id` (on every course table) + `store_id` are the discriminators;
  a tenant (merchant company) may own several stores.
- **Databases**: `shopdb` (course data, dev) / `shopdb_full` (perf tests) + `souqly_app` (our extension tables). See SCHEMA_NOTES.

## 2. Repository layout and ownership
```
server/src/
  app.js, server.js, config.js      shared (core)
  core/                             shared — written already, change only via `core:` PR
    db.js            query(), withTransaction()
    redis.js         redis client
    elastic.js       es client
    logger.js        JSON logs → console + Elasticsearch (souqly-logs-YYYY.MM.DD)
    events.js        in-process event bus (how modules talk without importing each other)
    errors.js        AppError + helpers
    pagination.js    keyset cursor helpers
    orderStatus.js   order lifecycle rules (used by Amal AND Noor)
    track.js         optional: write behaviour events into the course `events` table
    middleware/      auth (loadUser, requireAuth, requireRole, requireMerchant), validate,
                     requestLog, errorHandler
  modules/
    _example/   reference pattern (not loaded)
    auth/       YAMAN      admin/   YAMAN
    catalog/    ANAN       search/  ANAN
    cart/       AMAL       orders/  AMAL
    merchant/   NOOR
client/src/
  core/        shared: api client, AuthContext, Layout, RequireRole, DevUserSwitcher
  features/
    auth/ admin/ → YAMAN   catalog/ search/ → ANAN   cart/ orders/ → AMAL   merchant/ → NOOR
db/migrations/   index migrations, file name prefixed with owner
postman/         one collection per member: <name>.postman_collection.json
```

## 3. How a module is plugged in (no shared file edits needed)
- **Server**: `app.js` auto-loads every `src/modules/<name>/routes.js` (folders starting with `_` are skipped).
  Each exports `basePath` and `router`. Optional `subscribers.js` exports `register()` to listen to events.
- **Client**: `App.jsx` auto-loads every `src/features/<name>/routes.jsx`, which exports
  `routes` (react-router route objects) and `nav` (menu links: `{ to, label, roles }`).

So adding your feature never touches a file owned by someone else → no merge conflicts.

## 4. Inside a server module (layering)
```
routes.js      HTTP: path, middleware (auth/validate), calls service, shapes response
service.js     business rules, transactions, emits events
repository.js  ALL SQL for this module (only place with SQL + table/column names)
schemas.js     zod schemas for body/query/params
subscribers.js (optional) event listeners
```
See `server/src/modules/_example/` for a complete tenant-scoped example.

## 5. Cross-module communication (the independence rule)
Modules never import each other. They connect in only two ways:
1. **The DB** (each module writes its own SQL against the shared schema).
2. **Events** on `core/events.js` — fire-and-forget; if nobody listens, nothing breaks.

| Event | Emitted by | Payload | Consumed by |
|---|---|---|---|
| `product.changed` | Noor (merchant) | `{ productId, storeId, action: 'upsert'|'deactivate' }` | Anan → re-index product |
| `stock.changed` | Amal (orders), Noor (inventory) | `{ productId, storeId }` | Anan → refresh availability in index |
| `store.status_changed` | Yaman (admin) | `{ storeId, status }` | Anan → hide/show store's products in search |
| `user.deactivated` | Yaman (admin) | `{ userId }` | Yaman (auth) → revoke sessions |

## 6. Auth & session contract (everyone relies on this shape)
After login, `req.session.user = { id, name, role, tenantId, storeIds, storeId }`:
`id` = `souqly_app.accounts.id`, `role ∈ customer | merchant | admin`. For merchants: `tenantId`, all
`storeIds` of that tenant, and `storeId` = the active store (switched with `POST /api/auth/active-store`).
The core `loadUser` middleware copies it to `req.user`; `requireMerchant` sets `req.tenantId` + `req.storeId`.
In development, `X-Dev-User: role:accountId[:tenantId:storeId]` fills `req.user` without logging in (`DEV_AUTH=true`).
`GET /api/session` (core) returns the current user or `null`.

## 7. Key flows
- **Checkout (Amal)**: one InnoDB transaction → upsert per-store `customers` row → `SELECT … FOR UPDATE` product rows
  (ordered by id to avoid deadlocks) → verify stock → insert `orders` + `order_items` + `payments`(cod, authorized)
  → decrement `stock_qty` → COMMIT, else ROLLBACK → remove ordered items from Redis cart → emit `stock.changed`.
- **Cancel (Amal; Noor for merchant cancel)**: one transaction → lock order → set `cancelled` → restore stock
  → delete the authorized cod payment.
- **Product edit (Noor)** → MySQL write → emit `product.changed` → (Anan) ES index updated.
- **Every request** → `requestLog` → logger → Elasticsearch `souqly-logs-*` → (Yaman) Kibana.
