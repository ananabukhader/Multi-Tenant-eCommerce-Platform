# docs/schema

| File | What it is |
|---|---|
| `full-ddl.sql` | `SHOW CREATE TABLE` of every table of `shopdb` and `souqly_app`. Produced by `scripts/schema/dump-ddl.sh`; the header says on which machine, when, and with which row counts. The final file is taken on the demo machine after all migrations (004 to 008). |
| `erd.mmd` | the ERD as a Mermaid `erDiagram` (source) |
| `erd.png` | the same ERD rendered with `mmdc -i docs/schema/erd.mmd -o docs/schema/erd.png -w 2400 -s 2 -b white` |

To regenerate the DDL: `MYSQL_USER=<admin> MYSQL_PWD=<password> scripts/schema/dump-ddl.sh`

## Two databases

| Database | Content | Tables |
|---|---|---|
| `shopdb` | the course database (tenants, stores, catalogue, orders, payments, clickstream). We never change its tables; the only changes are the indexes of migrations 004 and 008 and the partitions of `events` (007). | `tenants`, `stores`, `customers`, `products`, `orders`, `order_items`, `payments`, `events` |
| `souqly_app` | the tables of our application | `accounts`, `account_customers`, `store_settings`, `checkout_idempotency`, and for the sharding bonus `tenant_shards`, `shard_stores`, `shard_products` |

No foreign key constraint is declared from `souqly_app` to `shopdb`, nor inside `souqly_app`. In the ERD these links are dashed lines labelled "logical": the application keeps them consistent (transactions in checkout, ownership checks in the merchant module). `events` also has no foreign keys (clickstream).

## Tenancy keys

Every row belongs to one tenant (a company) and, below it, to one store.

- `tenant_id` is in every business table: `stores`, `customers`, `products`, `orders`, `order_items`, `payments`, `events`, and in `accounts` for merchants.
- `store_id` is in the tables that are owned by a store: `customers`, `products`, `orders`, `events`, `account_customers`, `store_settings`. `order_items` and `payments` have no `store_id`; they belong to a store through their order (`order_id`).
- Uniqueness is per store, not global: `customers (store_id, email)` and `products (store_id, sku)`. `orders.order_number` and `stores.slug` are unique across the platform.
- The application never takes the keys from the request. The merchant module reads `tenant_id` and `store_id` from the session (`requireMerchant`) and puts both in the `WHERE` of every query; a resource of another store gives 404.
- The indexes put `store_id` first (`ix_orders_store_time`, `ix_orders_store_city_time`, `fk_orders_store`), so a store's pages read only its own rows.

## Notes

- The version of `full-ddl.sql` in the repository may come from a machine where not every migration was applied (the header shows the machine). In the final version `events` shows the 33 monthly partitions of migration 007; check its primary key there, because a partitioned table has to include the partition column in every unique key.
