# Souqly — Multi-Tenant eCommerce Marketplace (Group 09)

Advanced Database Systems (10636415) · Fall 2026 · An-Najah National University

| Member | Area |
|---|---|
| Yaman | Platform core, Auth & Accounts, Admin, Monitoring (Kibana) |
| Anan  | Catalogue & Search (Elasticsearch), Storefront |
| Amal  | Cart (Redis) & Orders / Checkout transactions |
| Noor  | Merchant dashboard (store, products, inventory, orders, sales) |


## Stack
React 18 + Vite · Node.js 22 + Express · MySQL 8.4 (course kit: shopdb / shopdb_full, raw SQL via mysql2; our tables in souqly_app) ·
Redis 7 (sessions, carts) · Elasticsearch 8 (search, logs) · Kibana 8 (monitoring).

## Local setup
```bash
# 0. Course DB: install the db102-capstone-kit (seed 42) → shopdb + shopdb_full. Then, once, as db102:
mysql -u db102 -p < db/migrations/000_create_souqly_app.sql
mysql -u db102 -p souqly_app < db/migrations/001_souqly_app_tables.sql

# 1. Redis + Elasticsearch + Kibana
docker compose up -d

# 2. API
cd server
cp .env.example .env        # MYSQL_PASSWORD of the `app` user
npm install
npm run dev                 # http://localhost:4000/api/health

# 3. Web client
cd ../client
npm install
npm run dev                 # http://localhost:5173
```
Kibana: http://localhost:5601 · Elasticsearch: http://localhost:9200

## Working without waiting for teammates
With `DEV_AUTH=true` in `server/.env` you can impersonate any user by sending the header
`X-Dev-User: <role>:<accountId>[:<tenantId>:<storeId>]` (e.g. `merchant:3:1:1`). In the web client, the
dev switcher in the top bar sets it for you. So nobody needs the real login to start working.
