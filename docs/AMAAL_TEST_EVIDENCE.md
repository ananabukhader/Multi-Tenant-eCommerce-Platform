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

A new test run on 29 October 2026, run ID 87512d279d0d, produced:
- 20 parallel checkout attempts with initial stock 5.
- 5 successful orders and 15 INSUFFICIENT_STOCK responses.
- 0 unexpected responses and final stock 0.
- SQL verification: orders 1200038–1200042 each had one item and one payment.

Attached records:
- [Complete runner output](evidence/amaal-concurrency-20261029-193200.txt)
- [SQL verification](evidence/amaal-concurrency-87512d279d0d-sql.txt)

These checks confirm response counts, final stock and complete successful orders.
They do not independently check every possible orphan-row condition.

## Pending

- Screenshots are optional unless required by the final submission instructions.



## Order-history query analysis

On 30 October 2026, EXPLAIN and EXPLAIN ANALYZE were run on shopdb
using MySQL 8.0.46-0ubuntu0.24.04.4 for customer 1 (768 orders).

The query returned 21 rows in approximately 35.3 ms in one local run.
It used fk_orders_customer in reverse order and PRIMARY for stores.
No Using filesort was reported. No index or schema changes were made.

- [EXPLAIN output](evidence/amaal-orders-explain-lab.txt)
- [EXPLAIN ANALYZE output](evidence/amaal-orders-analyze-lab.txt)

This is a lab result, not a shopdb_full result or an average benchmark.

Team decision: on 30 October 2026, the team accepted the shopdb lab analysis instead of the original shopdb_full checklist item.


## Cart and order fixes — 30 October 2026

- A suspended-store checkout returned Store not found without leaving
  the checkout form trapped behind saved-attempt recovery.
- Switching accounts on order details removed the previous account's
  details and showed Order not found for the other account.
- A guest cart write renewed the same cookie from 10:57:16 to 10:57:48 GMT
  expiry, preserving HttpOnly and SameSite=Lax.
- Client production build passed after the UI fixes.
- Two concurrent increment requests returned 200 and final quantity 2.
- An increment requesting total 6 with stock 5 returned 409.
- Increment 0 returned 400; rejected requests left quantity unchanged.
- The isolated test guest cart was cleaned.

[Atomic increment test output](evidence/amaal-cart-increment-20261030.txt)

Frontend integration: the catalogue addToCart helper must switch from
GET followed by absolute PUT to the new POST increment endpoint.
That helper belongs to the catalogue feature and has not been changed here.
