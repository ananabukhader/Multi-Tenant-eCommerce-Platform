# T05 Concurrency Control

## Local verification

- Baseline at `e518ab2`: 20 concurrent checkouts for five units. Five succeeded, 15 returned insufficient stock, and final stock was zero.
- Deadlock: A locked product 1 and requested 2. B locked product 2 and requested 1. MySQL rolled back B with `1213 ER_LOCK_DEADLOCK`. The reversed checkout-lock variant reproduced the same error.
- Ordered locks: The checkout repository uses `ORDER BY id` and `FOR UPDATE`. Across 1,000 transactions through that function, all succeeded with zero deadlocks. A shared lock order prevents the circular wait demonstrated with these two rows.
- Retry: The helper rolls back the transaction and retries errors 1213 and 1205, with up to three retries and jittered backoff. In the forced deadlock, B retried after 31 ms and both transactions committed. This run exercised 1213.

## Mixed workload

Run `619f4e469516cfd2` completed 2,020 checkouts and 997 cancellations with 50 workers in 60.32 seconds, at 50.01 successful order operations/s. The p95 latencies were 632.69 ms for cart, 1,492.26 ms for checkout, and 1,175.82 ms for cancellation.

SQL checks passed for stock balance, order items, COD payment expectations, and idempotency keys. Cancelled orders had their authorized COD payment removed. Cleanup completed. The lock counters increased by 0 deadlocks, 4,748 waits, and 431,118 ms of cumulative wait time.

## Evidence

- workers-local.txt: command, environment, and full local output.
- checkout-lock-reversed-local.txt: reversed locking trace.
- checkout-lock-reversed-innodb-local.txt: matching InnoDB report.

Final measurements on the demo laptop with the full dataset are pending.
