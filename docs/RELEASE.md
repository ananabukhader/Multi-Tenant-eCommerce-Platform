# Release steps

How a new version of Souqly is put on a machine, how to check it, and how to go back.

## 0. Before you start
- Everything to release is merged into `main` and the checkout is up to date: `git switch main && git pull`.
- A fresh full backup exists (and its age is below 26 h on the health dashboard):
  `sudo scripts/backup/full-backup.sh` (see `scripts/backup/pitr-drill.md`).
- MySQL is running with the binary log on (`SHOW VARIABLES LIKE 'log_bin'` = ON), so a point-in-time restore is possible if a
  migration goes wrong.

## 1. Migrations: order
Apply only the ones that are missing, always in numeric order, as the admin user:

| # | File | Database | Notes |
|---|---|---|---|
| 000 | `000_create_souqly_app.sql` | creates `souqly_app` | once |
| 001 | `001_souqly_app_tables.sql` | `souqly_app` | |
| 002 | `002_checkout_idempotency.sql` | `souqly_app` | |
| 003 | `003_checkout_cart_cleanup.sql` | `souqly_app` | not repeatable |
| 004 | `004_indexes.sql` | `shopdb` | six indexes; `004_indexes_down.sql` removes them |
| 005 | `005_tenant_shards.sql` | `souqly_app` | tenant shard map |
| 006 | `006_shard_directory.sql` | `souqly_app` | shard directory |

```bash
mysql -u <admin> -p <database> < db/migrations/<file>.sql
```
Build of the indexes of 004 on the full dataset takes a while and needs free disk space for the new indexes (about 1.4 GB on
the lab dataset, roughly 6x that on the full one): run it when the load is low.

## 2. Deploy
```bash
git pull
npm ci --prefix server && npm ci --prefix client
npm run build --prefix client            # static files in client/dist
# restart the API (process manager or `npm start --prefix server`)
```

## 3. Health check right after the deploy
1. `curl -s http://localhost:4000/api/health` must show `{"data":{"mysql":"up","redis":"up","elasticsearch":"up"}}`.
2. Smoke test: open the storefront, log in as a merchant, place a test order (see the test accounts in the README).
3. Open the **Souqly platform health** dashboard in Kibana: the four status tiles are 1, p95 latency is below 1 s, 5xx is 0
   for 5 minutes, no alert is firing in the alerts table.
4. `sudo scripts/backup/binlog-archive.sh` once, to confirm the backup chain still works after the change.

## 4. Rollback
Decide within the first minutes, before new orders pile up on the new version.

| What went wrong | What to do |
|---|---|
| Application bug only (no migration in the release) | `git switch --detach <previous tag or commit>`, rebuild the client, restart the API. |
| Index migration (004) hurts writes | `mysql -u <admin> -p shopdb < db/migrations/004_indexes_down.sql` (it removes only the six indexes it added). |
| A migration or a script damaged data | Point-in-time restore: restore the last full backup into a scratch database, replay the binary logs up to just before the bad transaction, copy the good rows back. The steps are scripted and timed in `scripts/backup/pitr-drill.sh`. |
| Database lost completely | Restore the last full backup (`zcat <file> \| mysql`), then replay the archived binary logs from the position stored in the `.info` file next to the backup. |

After a rollback, repeat step 3 and note what happened.
