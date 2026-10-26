# Test accounts (created by `npm run seed:dev-accounts`, password for all: `Souqly123!`)

Run once after the migrations (safe to re-run). The script prints the exact list for your data.

| Role | Email | Notes |
|---|---|---|
| admin | `admin@souqly.test` | |
| merchant | `merchant<tenantId>@souqly.test` | one per tenant; the script prints which tenants own the biggest stores (store 1 = 12% of orders) |
| customer | real emails from `customers` | the 5 customers with the most orders, linked to all their per-store rows → they already have order history |

New customers can also register normally from `/register`.
Locked yourself out while testing? `redis-cli del login_fail:<email>`
