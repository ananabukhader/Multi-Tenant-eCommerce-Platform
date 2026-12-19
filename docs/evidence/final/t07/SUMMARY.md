# T07: Backup and recovery (summary)

Measured on the lab machine (AMD Ryzen 5 3500U, 2.9 GB RAM given to WSL, MySQL 8.0.46, buffer pool 1 GB; `shopdb` with
1.2M orders, 2.9M order items, 8.8M events). The same scripts run unchanged on the demo laptop (MySQL 8.4); the full-size
numbers are added there.

## 1. What is in place
| Requirement | Result | Where |
|---|---|---|
| Binary log, ROW format | `log_bin=ON`, `binlog_format=ROW` | `schedule-20261217T203256Z.txt` (section "MySQL durability") |
| GTIDs | `gtid_mode=ON`, `enforce_gtid_consistency=ON` | same |
| Durable commits | `sync_binlog=1`, `innodb_flush_log_at_trx_commit=1` | same; config in `scripts/backup/mysql-durability.cnf` (installed by `enable-binlog-gtid.sh`) |
| 7-day binlog retention | `binlog_expire_logs_seconds=604800` | same |
| Full backup | `scripts/backup/full-backup.sh`: `mysqldump --single-transaction --source-data=2 --routines --triggers --events --set-gtid-purged=ON` of `shopdb` and `souqly_app`, gzip, timestamp, SHA-256 checksum, `.info` file with the binlog position, keeps the last 7, logs duration and size | `backup.log` lines in the schedule evidence |
| Binary log archive | `scripts/backup/binlog-archive.sh`: `FLUSH BINARY LOGS`, copies closed logs out of the data directory (verifies the size) | same |
| Schedule (cron in WSL) | daily 02:00 full backup, every 15 minutes binlog archive; `install-cron.sh` | `crontab -l` and the run log in the schedule evidence; 13 archive runs, the cron ones at 21:30, 21:45, 22:00, 22:15, 22:30 |

Full backup numbers (lab dataset, 5 runs): **355 MB** compressed (372,136,7xx bytes), **180 s to 502 s** (the spread is the
disk cache and other work on the laptop at the same time; the backup done inside the drill took 240 s). Checksums verified
with `sha256sum -c`.

`mysqlsh` (`util.dumpInstance`) is not installed on the lab machine, so the comparison with `mysqldump` was not done; the
script switches to it with `USE_MYSQLSH=1` if it is available on the demo laptop.

## 2. The drill (`pitr-drill.sh`, evidence `pitr-drill-20261217T201859Z.txt`)
Backup, 5 new orders, then `UPDATE shopdb.products SET price = 0 WHERE store_id = 7` (197 products, total price
7134.28 -> 0.00), one more order after the mistake. The bad transaction was found in the binary log with
`mysqlbinlog --base64-output=DECODE-ROWS -vv` (GTID `...:21`, start position 34237, 197 rows). The backup of `products` and
`orders` was restored into the scratch database `shopdb_pitr`, the logs were replayed on it skipping that GTID, and the
corrected prices were copied back to `shopdb`.

Result: the checksum of `(id, price)` of store 7 after the fix equals the one before the mistake
(`crc=443854061711`, `sum_price=7134.28`), and all 6 orders made after the backup (5 before the mistake, 1 after it) are still in `shopdb.orders`.

| Step | Time |
|---|---|
| 1. full backup | 241.1 s |
| 2-5. activity, mistake, damage | 0.9 + 0.1 + 0.2 + 0.1 s |
| 6. archive logs, find the bad transaction | 0.9 s |
| 7. restore `products` + `orders` into the scratch database | 525.9 s |
| 8. replay of the binary logs | 1.1 s |
| 9. verify | 1.9 s |
| 10. copy the fixed prices back | 4.9 s |
| 11. final proof | 0.5 s |

## 3. RPO and RTO
| Failure | RPO (data lost) | RTO (time to be back) |
|---|---|---|
| A wrong `UPDATE` / `DELETE` (this drill) | 0 transactions: every commit is in the binary log (`sync_binlog=1`) and the replay skips only the bad one | **532 s** measured (restore 526 s + replay 1.1 s + copy back 4.9 s) on the lab dataset. The restore is the slow part because the script loads the whole `orders` table (1.2M rows).. On the full dataset (about 40x more orders) restoring `orders` is proportionally longer: to be measured on the demo laptop |
| MySQL process or machine crash | 0 (durable settings; InnoDB recovers from the redo log on start) | the time MySQL needs to start (seconds to a minute) |
| Disk of the machine lost | at most 15 minutes (only archived logs survive; the archive runs every 15 min) | restore of the last full backup + replay of the archived logs; not measured: needs the full restore of both databases (about the cost of step 7 for every table) |

## 4. Run on the demo laptop
```bash
sudo scripts/backup/enable-binlog-gtid.sh      # once, restarts MySQL
sudo scripts/backup/install-cron.sh            # schedule
sudo scripts/backup/pitr-drill.sh              # the drill, evidence is written to docs/evidence/final/t07/
sudo scripts/backup/schedule-evidence.sh       # after a few 15-minute cycles
```
