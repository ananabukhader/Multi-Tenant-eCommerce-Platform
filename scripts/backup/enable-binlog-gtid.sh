#!/usr/bin/env bash
# Usage: sudo scripts/backup/enable-binlog-gtid.sh
#   Installs scripts/backup/mysql-durability.cnf into /etc/mysql/conf.d/ (binary log ROW, GTID on, sync_binlog=1,
#   innodb_flush_log_at_trx_commit=1, 7-day binlog retention), restarts MySQL and prints the resulting variables.
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "run as root (sudo)" >&2; exit 2; }
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
install -m 644 "$here/mysql-durability.cnf" /etc/mysql/conf.d/souqly-durability.cnf
systemctl restart mysql
for _ in $(seq 1 60); do mysqladmin -uroot --socket=/var/run/mysqld/mysqld.sock ping >/dev/null 2>&1 && break; sleep 2; done
mysql -uroot --socket=/var/run/mysqld/mysqld.sock -t -e "SELECT VERSION() AS version;
  SHOW VARIABLES WHERE Variable_name IN ('log_bin','binlog_format','gtid_mode','enforce_gtid_consistency','sync_binlog','innodb_flush_log_at_trx_commit','binlog_expire_logs_seconds')"
