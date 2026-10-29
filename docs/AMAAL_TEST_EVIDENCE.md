# Amaal — Cart and Orders Test Evidence

Tests performed locally on 27–29 October 2026 using shopdb and Redis.
This is a summary of outputs shared in the project chat, not a raw test log.

| Test | Observed result |
|---|---|
| Guest merge | Customer quantity 2 + guest quantity 1 = 3. |
| Repeated merge | Reusing the guest cookie kept quantity 3. |
| Guest cleanup | Guest key EXISTS returned 0; response cleared the cookie. |
| Cart TTL | A successful write refreshed TTL to 604800 seconds. |
| Insufficient stock | Quantity 6 with stock 5 returned 409 INSUFFICIENT_STOCK. |
| Inactive product | Adding inactive product 6 returned 404. |
| Rejected writes | Cart remained at quantity 3. |
| Suspended store | Adding its product returned 404; its items were excluded from GET cart. |
| Test cleanup | Temporary suspension removed and test cart returned to empty. |
| Checkout replay | Same key and body returned order 1200029 again, with already_cleaned metadata. |
| Cancellation | Order became cancelled and payment was null. |
| Rollback | For transient order 1200030: orders, items, payments and test idempotency record counts were 0; stock remained 5 and cart retained its item. |
| Monetary consistency | Order 1200015: subtotal and item totals were 20.00; item count and summed quantities were 2. |
| COD payment | Order 1200022: authorized COD payment amount and order total were both 10.00 ILS, with tenant 1. |
| Client build | npm run build completed successfully. |

## Concurrency evidence

The earlier run was reported as 5 successful checkouts and 15 stock
rejections from 20 parallel attempts, with final stock 0.

Retained SQL output showed orders 1200022–1200026 each had one item row
and one payment row. The complete runner output is not attached here.

## Pending

- EXPLAIN on shopdb_full.
- Complete concurrency log and screenshots if required for submission.
