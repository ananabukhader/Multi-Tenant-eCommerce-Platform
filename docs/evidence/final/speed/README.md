# Shopper flow and checkout performance

- Browser smoke test: opened a store, added one item to the cart, completed COD checkout, found the pending order in My orders, opened its details, and cancelled it. The cancelled order no longer showed an authorized payment.
- An account with no orders showed the empty state and a Browse stores link.
- API verification: the next cursor returned an older order on page two. An owner received HTTP 200 for order details and a different customer received HTTP 404.
- Local search displayed its unavailable state and retry action while Elasticsearch was down. Search results still need verification on the demo environment.
- Local benchmark `8badd5d0b44b5a42`: 30 sequential checkouts in store 1. Checkout p95 was 136.45 ms against a target of less than 1,000 ms. Cart PUT and GET p95 were 26.87 ms and 21.51 ms.
- Order history returned all 30 benchmark orders across two pages in 20.68 ms and 39.87 ms. The runner cleaned up its fixtures.

See `checkout-local.txt` for the command, environment, and full output.
Repeat the benchmark on the demo laptop with the full dataset and save the measured output as `checkout.txt`.
