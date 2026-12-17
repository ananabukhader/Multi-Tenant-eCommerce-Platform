# Tenant-based sharding

The shard key is tenant_id. Each tenant's stores, products, customers,
orders, and payments stay together, so checkout commits on one MySQL
instance. Authentication and routing directories stay on the primary.
The router caches shard assignments briefly in Redis. SHARDING_ENABLED
defaults to false.

## Local results

- Tenant 9 (stores 9 and 189) was copied from port 3306 to port 3308 in
  47.601 seconds. All copied tables matched by row count and SHA-256.
  The copy included 197 products, 6,708 customers, and 26,692 orders.
- Checkout created order 1000000000 on port 3308 only. Order history
  and details found it. Cancellation restored stock from 154 to 155
  and removed the authorized COD payment.
- Store 9's merchant could read the order. Store 1 could list its
  own orders and received HTTP 404 for the store 9 order.
- Catalog pagination showed store 9 once. Category counts matched SQL
  at 11,402 visible products. Admin ordersToday matched SQL at 2.
- With sharding disabled, store 9 opened from the retained primary copy.

## Cutover and rollback

An isolated restore of the tenant-specific backup recovered both stores,
26,692 orders, and 195,544 events. After verification, source rows were
deleted from shard 0 in batches of up to 5,000. The source had zero
tenant 9 stores, orders, and events after deletion. Store 1 remained
present and tenant 9 continued to map to shard 1.

After deletion, store 9 opened and appeared once in the shared catalog.
Checkout returned HTTP 201 for order 1000000001. Order history found it
and cancellation succeeded.

Rollback after source deletion requires moving the tenant back, including
writes committed on shard 1. Flipping the flag alone would expose the
primary catalog without the moved tenant. The retained tenant-specific
backup was tested in a separate MySQL instance before source deletion.

Copy log: copy-tenant-9-local.txt
