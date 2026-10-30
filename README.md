# Souqly

A multi-tenant eCommerce marketplace. Many independent stores sell on one platform: shoppers browse
and buy from every store, merchants manage their own stores, and platform admins manage stores and accounts.

Built for Advanced Database Systems (10636415), An-Najah National University, Fall 2026.

## Stack
- **Client:** React 18 + Vite
- **API:** Node.js 22 + Express, raw parameterized SQL (mysql2)
- **MySQL 8:** the course dataset (`shopdb` / `shopdb_full`) plus our own tables in `souqly_app`
- **Redis 7:** sessions and shopping carts
- **Elasticsearch 8 + Kibana 8** (optional): product search, request logs and monitoring dashboards

## Project structure
```
server/             Express API — src/core (shared infrastructure), src/modules/<feature>
client/             React SPA — src/core (shared UI), src/features/<feature>
db/migrations/      creates the souqly_app database and its tables
docs/               API reference (API_CONTRACT.md) and course schema summary (schema.sql)
docker-compose.yml  Redis, Elasticsearch and Kibana for local development
```

## Prerequisites
- Node.js 22+
- MySQL 8 loaded with the course dataset (db102-capstone-kit, **seed 42**) → `shopdb` and `shopdb_full`,
  with the `app` user (SELECT/INSERT/UPDATE/DELETE) and an admin user (`db102`)
- Redis 7 (local install or Docker)
- Optional: Elasticsearch 8 + Kibana 8

## Setup
```bash
# 1. Database — once, as the admin user
mysql -u db102 -p < db/migrations/000_create_souqly_app.sql
mysql -u db102 -p souqly_app < db/migrations/001_souqly_app_tables.sql
mysql -u db102 -p souqly_app < db/migrations/002_checkout_idempotency.sql
mysql -u db102 -p souqly_app < db/migrations/003_checkout_cart_cleanup.sql

# 2. Redis (+ Elasticsearch/Kibana) — or run redis-server locally
docker compose up -d

# 3. API
cd server
cp .env.example .env          # set MYSQL_PASSWORD and SESSION_SECRET
npm install
npm run seed:dev-accounts     # test logins (safe to re-run)
npm run dev                   # http://localhost:4000/api/health

# 4. Web client
cd ../client
npm install
npm run dev                   # http://localhost:5173 (proxies /api to :4000)
```
Apply migrations in order. For an existing database, run only missing migrations.
Migration 003 is not repeatable: do not rerun it if `cart_revision` and
`purchased_items` already exist in `souqly_app.checkout_idempotency`.

On Windows with MySQL/Redis inside WSL, use `127.0.0.1` instead of `localhost` in `server/.env`.
Kibana: http://localhost:5601 · Elasticsearch: http://localhost:9200

## Test accounts
Created by `npm run seed:dev-accounts`. Password for all: `Souqly123!`

| Role | Email |
|---|---|
| admin | `admin@souqly.test` |
| merchant | `merchant<tenantId>@souqly.test` — one per tenant (e.g. `merchant1@souqly.test` → stores 1 and 181) |
| customer | the 5 customers with the most orders in the dataset (the script prints their emails) |

New customers can register at `/register`. After 5 failed sign-ins an email is locked for 15 minutes;
to unlock it in development: `redis-cli del login_fail:<email>`.

## Development login
With `DEV_AUTH=true` in `server/.env` (never in production), a request can act as any user with the header
`X-Dev-User: <role>:<accountId>[:<tenantId>:<storeId>]`, e.g. `merchant:2:1:1`.
In the web client, the "dev as" field in the top bar sets it.
