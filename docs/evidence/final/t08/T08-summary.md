# T08 (bonus): read replica and failover

Author: Nour (Group 09). Measured on the lab data (1.2M orders, 8.8M events) on one laptop: i7-10850H, 12 logical CPUs, 7.7 GB RAM given to WSL, MySQL 8.4.11, buffer pool 1152 MB. Source and replica run on the same machine and the same disk, so absolute numbers are pessimistic for lag and are not a production forecast.

## Setup

| | Source | Replica |
|---|---|---|
| Port | 3306 | 3307 |
| `server_id` | 1 | 2 |
| Data | `shopdb`, `souqly_app` | clone of the source (CLONE plugin) |
| Mode | GTID on, binlog row format | GTID on, `SOURCE_AUTO_POSITION=1`, 4 parallel applier workers, `read_only` and `super_read_only` on |

Replication is asynchronous and GTID based: the replica asks the source for every transaction it does not have, so after a restart or a promotion nothing has to be located by file name and position. The replication user and its password exist only on the source and in the environment of the command that creates them (never in a file in the repository). Scripts: `scripts/replication/replica.sh` (init, seed, status, stop, remove), `lag-test.sh`, `failover.sh` (drill, restore), `app-check.sh`.

## 1. Replication lag

Method: a "heartbeat" row is updated on the source once per second, and the time until the replica shows it is the lag. This is measured while a write load runs on the source for 20 seconds.

| Load | Rows written | Samples | Lag min / median / max | Catch-up after the load stops | Rows source = replica | GTID sets equal |
|---|---|---|---|---|---|---|
| Moderate (1 writer, 200 rows per transaction, about 3,800 rows/s) | 75,600 | 19 | 44 / 48 / 57 ms | 43 ms | yes | yes |
| Heavy (4 writers, 5,000 rows per transaction, about 38,000 rows/s) | 760,000 | 5 | 51 / 3,220 / 7,343 ms | 4,021 ms | yes | yes |

Reading: under a normal write rate the replica is about 50 ms behind (about 40 ms of that is the cost of starting the `mysql` client). Under a deliberately extreme load lag grows to seconds, because big transactions are applied only after they commit on the source, and the replica is competing with the source for the same disk and CPU. In every run the replica reached exactly the source's GTID set once the load stopped, with identical row counts. Heavy-load numbers vary from run to run on this laptop (an earlier run with a flawed timer was discarded). Reads that need the latest write must still go to the source.

## 2. Failover drill

Steps (`scripts/replication/failover.sh drill`): check that the replica is caught up, stop the source, promote the replica (`STOP REPLICA; RESET REPLICA ALL; read_only OFF`), write a row on it, compare with the source's last GTID set.

| Result | Value |
|---|---|
| Replica state before | same `gtid_executed` as the source (`...:1-925`) |
| Stopping the source (clean stop) | 9,983 ms |
| **Failover time** (source down until the new primary accepted a write) | **254 ms** |
| Transactions of the old source missing on the new primary | none (`GTID_SUBTRACT` is empty) |
| `shopdb.orders` before / after | 1,200,001 / 1,200,001 |
| New primary | `read_only = 0`, accepted a new write |

Application check (`scripts/replication/app-check.sh`), same customer and product both times:

| | API still on the stopped source (3306) | API restarted with `MYSQL_PORT=3307` |
|---|---|---|
| `GET /api/health` | `mysql: down` | `mysql: up` |
| add to cart | HTTP 500 | HTTP 200 |
| `POST /api/orders` (checkout) | HTTP 500 | **HTTP 201**, order created, stock 433 to 432 |

## 3. What this does not give you

- The 254 ms is only the promotion step. Noticing the outage and pointing the application to port 3307 (restart with `MYSQL_PORT=3307`, no code change) were manual here; there is no automatic failover or virtual IP.
- Replication is asynchronous. In this drill the source was stopped cleanly after the replica had caught up, so nothing was lost. After a real crash under load, transactions committed on the source but not yet received by the replica would be lost. Semi-synchronous replication or Group Replication would reduce that risk at a cost in write latency; not tested here.
- After the drill the old source has to be rebuilt as a replica of the new primary (we simply restored the original and re-cloned the replica). Writes made on the promoted instance were discarded.
- One replica on the same machine protects against a MySQL process failure, not against losing the machine.
- The evidence headers of `lag-test`, `failover` and `app-check` list `database: ... :3306` and row counts read from the source; this is the shared header only.

## Evidence (`docs/evidence/final/t08/`)

`replica-status-*.txt` (state, GTID sets, applier workers), `moderate-lag-*.txt`, `lab-lag-*.txt` (heavy load), `lab-failover-*.txt`, `api-on-old-primary-app-*.txt`, `api-on-new-primary-app-*.txt`.
