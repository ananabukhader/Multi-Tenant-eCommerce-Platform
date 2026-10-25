# Conventions

## Git
- `main` is protected: changes only through Pull Requests.
- Branch names: `<name>/<short-desc>` e.g. `amal/checkout-transaction`, `noor/sales-dashboard`.
- Small PRs, one feature each. PR title: `[area] what changed` (e.g. `[cart] merge guest cart on sign-in`).
- Reviews: any one teammate approves. Since you only touch your own folders, you may self-merge
  after 48h without review if nobody responds — except `core:` PRs, which need one approval.
- Pull `main` before starting a session: `git pull origin main && git merge main`.

## API
- Base path `/api`. JSON in, JSON out. camelCase in JSON, snake_case in SQL.
- Success: `{ "data": ..., "meta": { ... } }` (`meta` only for lists).
- Error: `{ "error": { "code": "SNAKE_CASE", "message": "human text", "details": ... } }`.
- Status codes: 200 OK, 201 created, 204 no body, 400 validation, 401 not signed in,
  403 wrong role, 404 not found (also for other tenants' data — never 403, never leak existence),
  409 conflict (e.g. insufficient stock, invalid status transition), 500.
- Lists use keyset pagination: `?limit=20&cursor=<opaque>` → `meta: { nextCursor }` (null at end).
  Default limit 20, max 100. Never `OFFSET` on orders/events. Keyset on `id` (no `(store_id, created_at)` index exists).
- Money: return as string with 2 decimals as stored in DB (`"149.90"`); never float math in JS for totals —
  compute totals in SQL or with integer cents.
- Dates: ISO-8601 UTC strings.

## Code
- ES modules (`import`), async/await, no callbacks.
- Validate every input with zod via `validate({ body, query, params })`.
- Throw `AppError` helpers (`notFound()`, `conflict()`, …); never `res.status(500)` manually.
- SQL lives only in `repository.js`. Use `?` placeholders. Use `withTransaction` for multi-statement writes.
- Log with `logger.info/warn/error(msg, fields)` — not `console.log`.
- No secrets in git. Use `.env` (copy from `.env.example`).

## Testing your work alone
- Use `X-Dev-User` header (Postman) or the dev switcher (web) to act as any role.
- Keep a Postman collection for your endpoints in `postman/<name>.postman_collection.json`.
- For every endpoint, test: happy path, validation error, wrong role, and **another tenant's/store's id → 404**.
- Test performance on store 1 (biggest) and, for the report, on `shopdb_full`.
