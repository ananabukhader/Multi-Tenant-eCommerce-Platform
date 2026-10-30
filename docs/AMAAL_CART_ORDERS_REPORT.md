# Cart and Orders / Checkout — Implementation and Validation

**Project:** Souqly — Group 09  
**Contributor:** Amaal  
**Course:** Advanced Database Systems (10636415)  
**Validation dates:** 27–30 October 2026  
**Status:** Implementation, functional validation and lab-dataset query analysis completed. No full-dataset measurement is claimed.

## 1. Scope

This contribution covers:
- UC-06: Manage Cart.
- UC-07: Place Order, including stock validation.
- UC-08: Track Orders.
- UC-09: Cancel Order.

The implementation uses Redis for carts, MySQL transactions for checkout and cancellation,
and React pages connected to the real API.

## 2. Environment and database boundaries

Functional tests used the lab dataset in `shopdb`, containing approximately
1.2 million seeded orders. Application extension tables are stored in `souqly_app`.

The implementation does not alter course table definitions or add indexes to them.
SQL queries use parameters. Checkout obtains tenant and currency values from the selected

store in the database. Order access is restricted through account/customer ownership.

MySQL and Redis were running locally under WSL. Development API tests used
`X-Dev-User`; this authentication mechanism is for development only.

## 3. Redis cart

Customer carts use `cart:u:{accountId}` and guest carts use `cart:g:{uuid}`.
Each cart is a Redis hash mapping product IDs to quantities.

Cart writes refresh a seven-day TTL (604800 seconds). Companion revision keys
support safe checkout cleanup.

Guests receive an HttpOnly `guest_cart` cookie with SameSite=Lax and a seven-day
lifetime. The cookie is Secure in production.

### Validation and display

Before accepting a quantity, the API verifies that:
- The product is active.
- Its store is not suspended.
- The quantity does not exceed available stock.
- The request quantity is an integer within the accepted range.

Cart products are loaded in one parameterized SQL query using `IN (?)`,
joined with stores and application store settings. Inactive products and products
of suspended stores are excluded from the response.

Results are grouped by store, preserving each store's currency. Monetary calculations
use integer cents with BigInt, and API monetary values remain decimal strings.

### Guest merge

When a customer sends a guest cart cookie, a Lua script atomically increments
customer quantities, refreshes the customer cart TTL and revision, and deletes
the guest cart key. The API clears the guest cookie.

Repeating the request with the old guest cookie does not merge the items again.

## 4. Transactional checkout

Checkout is performed separately for each store.

The MySQL transaction:
1. Validates the customer account and selected store.
2. Selects the relevant cart products for that store.
3. Locks active products in product-ID order using `FOR UPDATE`.
4. Validates product availability and requested quantities.
5. Creates or finds the store-specific customer and links it to the account.
6. Inserts a pending web order using database product prices.
7. Inserts order items with tenant information.
8. Decreases stock using guarded updates and checks affected rows.
9. Inserts an authorized cash-on-delivery payment.
10. Saves idempotency information before committing.

Subtotal equals the sum of item line totals; item count equals the sum of quantities.
Shipping fee and discount are zero for the implemented flow. Payment amount and
currency match the order.

After commit, the service attempts Redis cart cleanup and emits stock-change events.
A Redis cleanup failure does not undo an already committed MySQL order.

## 5. Idempotency and checkout recovery

`POST /api/orders` requires a valid `Idempotency-Key`.

The durable idempotency record is scoped to the account and stores a request hash,
order ID and cart cleanup information. It is held in `souqly_app`, rather than
an expiring Redis-only idempotency record.

Reusing the same key and checkout body returns the original order. Reusing the
key with different checkout details returns `409 IDEMPOTENCY_KEY_CONFLICT`.

A token-protected Redis lock coordinates checkout attempts for the same account.
Cart cleanup uses a revision comparison and an order cleanup marker:
- `cleaned`: cleanup completed.
- `already_cleaned`: the same order was already cleaned.
- `changed`: a newer cart revision was preserved.
- `unavailable`: cleanup information was unavailable.

A cleanup failure after commit can return `503 CART_CLEANUP_PENDING`.
The client retains the original key and body so the same attempt can be retried.

The browser stores unresolved attempts in sessionStorage, scoped by account and store.
This recovery mechanism is limited to that browser tab's session storage.

## 6. Order history and cancellation

Order history resolves customer IDs through `souqly_app.account_customers`.
It uses descending order-ID keyset pagination and returns a next cursor.

Order details include items, store, shipping, monetary totals and payment.
An order belonging to another account returns 404.

Cancellation locks the owned order inside a transaction and permits cancellation
only while pending. It changes the status to cancelled, updates the timestamp,
restores item stock and deletes the authorized COD payment in the same transaction.
Stock-change events are emitted after commit.

## 7. Client implementation

The implemented pages are:
- `/cart`: products grouped by store, quantity controls, removal, clear cart
  and a checkout action for each store.
- `/checkout/:storeId`: shipping fields, COD payment, store-specific summary,
  saved-attempt recovery and order confirmation.
- `/orders`: order history with status badges and Load more pagination.
- `/orders/:orderId`: item, shipping and payment details, totals and pending-order cancellation.

The cart navigation counter refreshes after cart mutations and successful checkout.
The four feature pages were restyled to follow the team's supplied visual design,
while retaining the real API, per-store currencies and checkout behavior.

The shared navigation header was not redesigned as part of these feature changes.
Product illustrations are placeholders because the course product schema has no images.

## 8. Validation evidence

| Check | Observed result |
|---|---|
| Client production build | `npm run build` completed successfully after the page changes. |
| Cart controls | Adding, increasing, decreasing, removing and clearing items worked in manual testing. |
| Guest merge | Customer quantity 2 plus guest quantity 1 produced quantity 3 and total 30.00 ILS. |
| Merge replay | Reusing the old guest cookie kept quantity 3. |
| Guest cleanup | The response cleared the cookie; Redis EXISTS for the guest cart returned 0. |
| Cart TTL | TTL after a successful write returned 604800 seconds. |
| Excess quantity | Requesting 6 when stock was 5 returned 409 INSUFFICIENT_STOCK. |
| Inactive product | Adding inactive product 6 returned 404 NOT_FOUND. |
| Rejected writes | The customer cart remained at quantity 3 after rejected requests. |
| Suspended store | Adding its product returned 404 and GET cart excluded its items. |
| Store restoration | Removing the temporary suspension restored the original cart response. |
| Idempotent replay | Repeating checkout returned the same order ID with already_cleaned cleanup metadata. |
| Checkout cleanup failure | An injected post-commit cleanup failure returned 503; retry reused the saved order and completed cleanup. |
| Cancellation | Pending orders became cancelled and their authorized COD payment was removed. |
| Invalid cancellation | Shipped-order cancellation returned 409. |
| Ownership | Access to another account's order returned 404. |
| Historic orders | A seeded customer could see historic course orders. |
| Multiple currencies | A store checkout in EUR returned the correct 43.35 EUR total. |

### Concurrency test

The concurrency test used a product with stock 5 and 20 parallel checkout attempts
from different development customers.

Observed outcome:
- Exactly 5 checkout attempts succeeded.
- The remaining 15 were rejected for insufficient stock.
- Final stock was 0, with no negative stock.
- The five successful orders each had an order-item row and payment row.

These results validate the tested run; they are not a performance benchmark.
Raw command output should accompany the final PR/report evidence.

### Transaction rollback test

A temporary exception was injected inside the checkout transaction.
The server logged the transient order ID 1200030 and returned HTTP 500.

Database checks after rollback found:
- Orders for that ID: 0.
- Order items for that ID: 0.
- Payments for that ID: 0.
- Idempotency records for the test key: 0.
- Product 12020 stock remained 5.
- The cart retained its item.

The temporary exception was removed and the server restarted.
The service file had no remaining diff from this test.
An unused auto-increment ID after rollback is expected and does not indicate a saved order.

### Temporary test data

The suspended-store test inserted an application settings row for store 1,
which originally had no settings row. The temporary row was removed after the test.
The test cart item was also removed, returning the customer cart to its initial empty state.

## 9. Order-number decision

New order numbers use `SQ-` followed by 20 hexadecimal characters generated from
10 random bytes. The resulting value is 23 characters long.

The team approved this format. It differs from the store-and-timestamp example
in the schema notes. It uses 80 random bits, but the database does not enforce
order-number uniqueness; a collision remains theoretically possible.

## 10. Query-plan analysis — lab dataset

Test date: 30 October 2026.
Database: shopdb (lab dataset).
MySQL: 8.0.46-0ubuntu0.24.04.4.
Customer ID: 1, with 768 orders.

The tested query uses the order-history SELECT and store join,
with WHERE o.customer_id IN (1), ORDER BY o.id DESC and LIMIT 21.
The extra row supports a page size of 20 and next-cursor detection.

### EXPLAIN results

- Orders used fk_orders_customer with access type ref.
- The estimated matching order count was 768.
- Backward index scan supported descending order ID.
- No Using filesort was reported.
- Stores used PRIMARY with access type eq_ref.
- The tenant condition was checked during the store join.

### EXPLAIN ANALYZE results

- The query returned 21 rows in approximately 35.3 ms.
- The reverse customer-index lookup returned 21 order rows.
- The store primary-key lookup executed 21 times.
- LIMIT stopped execution after 21 joined rows.

This is one local execution, not an average or a load-test result.
It covers the first page for one customer, without a status filter.
Multiple customer IDs, later cursors and other filters may produce
different execution plans.

### Evidence

- [EXPLAIN output](evidence/amaal-orders-explain-lab.txt)
- [EXPLAIN ANALYZE output](evidence/amaal-orders-analyze-lab.txt)

No index or schema changes were made.

The analysis used the available shopdb lab dataset.
No shopdb_full measurement is claimed. The original team checklist
specified shopdb_full; on 30 October 2026, the team agreed to accept
this shopdb lab analysis instead. No full-dataset result is claimed.

## 11. Remaining work and limitations

- The team approved using the documented shopdb lab analysis instead of the original shopdb_full checklist item on 30 October 2026.
- Concurrency logs and SQL evidence are attached in section 12. Screenshots are optional unless required by the submission instructions.
- Update the team checklist and include this section in the combined report.
- Optional behavioral tracking through `track()` is not claimed as completed.
- Manual fault injection and local tests do not establish correctness under every possible failure.


## 12. Attached concurrency evidence

Run 87512d279d0d on 29 October 2026 completed with 5 successful
checkouts, 15 insufficient-stock responses, 0 unexpected responses
and final stock 0.

SQL verification confirmed that orders 1200038–1200042 each
had one item row and one payment row.

- [Complete runner output](evidence/amaal-concurrency-20261029-193200.txt)
- [SQL verification](evidence/amaal-concurrency-87512d279d0d-sql.txt)
- [Test evidence summary](AMAAL_TEST_EVIDENCE.md)
