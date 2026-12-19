# Point-in-time recovery drill

`scripts/backup/pitr-drill.sh` proves that a deliberate mistake can be undone **without losing the orders made after the
backup**. Every step is timed; the output is saved to `docs/evidence/final/t07/pitr-drill-<time>.txt`.

## Why it works
- A full backup (`full-backup.sh`) is a consistent snapshot (`--single-transaction`) that also records the binary log file and
  position (`--source-data=2`) at the moment of the snapshot.
- Everything that happens afterwards is in the binary log (`log_bin=ON`, `binlog_format=ROW`, `sync_binlog=1`, GTIDs on), and
  `binlog-archive.sh` copies the closed logs out every 15 minutes, so the logs survive a lost data directory.
- Restore = backup + replay of the logs up to the moment before the mistake.

## The scenario (what the script does)
| # | Step | What happens |
|---|---|---|
| 1 | Full backup | `shopdb` + `souqly_app`, compressed, checksum, binlog position noted |
| 2 | Normal activity | 5 new orders are inserted (a customer buying after the backup) |
| 3 | State before | store 7: number of products, sum of prices, checksum of `(id, price)` |
| 4 | **The mistake** | `UPDATE shopdb.products SET price = 0 WHERE store_id = 7` (a forgotten condition, in real life), then one more legitimate order |
| 5 | The damage | all 197 products of store 7 cost 0 |
| 6 | Find the bad transaction | the closed logs are decoded with `mysqlbinlog --base64-output=DECODE-ROWS -vv`; the transaction that updated 197 rows of `products` is found with its **GTID** and **start position** |
| 7 | Restore the backup into a scratch database | `shopdb_pitr` receives `products` and `orders` from the backup (foreign keys dropped, the scratch copy has no parent tables) |
| 8 | Replay the binary logs on the scratch copy | `mysqlbinlog --exclude-gtids=<bad GTID> --skip-gtids --rewrite-db='shopdb->shopdb_pitr' --disable-log-bin`: everything after the backup is applied **except** the bad transaction (so the order made after the mistake is kept). `--stop-position=<start position>` is the alternative that stops just before the mistake |
| 9 | Verify | the scratch copy equals the state of step 3 (same checksum) |
| 10 | Copy back | `UPDATE shopdb.products ... JOIN shopdb_pitr.products SET price = ...` for store 7, only rows that differ, only the `price` column |
| 11 | Prove | prices are exactly the original; the orders made after the backup (before and after the mistake) are still in `shopdb.orders` |

The live database stays online during steps 6-9; only the final copy-back touches it, and only the damaged rows.

## RPO and RTO
- **RPO (data we can lose)** = 0 committed transactions for a mistake or a crash, because every commit is in the binary log
  (`sync_binlog=1`, `innodb_flush_log_at_trx_commit=1`). If the *machine disk* is lost the RPO is up to 15 minutes (the archive
  interval), because only archived logs survive.
- **RTO (time to be fully back)** = restore of the backup + replay of the logs + copy back. See the table in
  `docs/evidence/final/t07/SUMMARY.md` (measured on the lab dataset; the same run on the full dataset is done on the demo laptop).

## Run it
```bash
sudo scripts/backup/enable-binlog-gtid.sh     # once: binary log ROW, GTID on, durable settings, 7-day retention
sudo scripts/backup/install-cron.sh           # once: daily full backup 02:00, binlog archive every 15 minutes
MYSQL_USER=<admin> MYSQL_PWD='<password>' MYSQL_HOST=127.0.0.1 scripts/backup/pitr-drill.sh   # the drill (about 20 minutes on the lab dataset)
```
Without `sudo`, pass an admin account instead: `MYSQL_USER=<admin> MYSQL_PWD='<password>' MYSQL_HOST=127.0.0.1 scripts/backup/pitr-drill.sh`
(the password is read from the environment and never written to a file). The drill deletes its own test orders and the scratch
database at the end (`KEEP_ORDERS=1`, `KEEP_SCRATCH=1` keep them).

## Restore from scratch (disaster)
```bash
zcat /var/backups/souqly/full/full-<time>.sql.gz | mysql                       # the backup (checksum: sha256sum -c <file>.sha256)
mysqlbinlog --start-position=<pos from the .info file> binlog.0000NN ... | mysql   # replay the archived logs, oldest first
```
