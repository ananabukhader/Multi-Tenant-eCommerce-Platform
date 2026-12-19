#!/usr/bin/env bash
# Usage: [MYSQL_USER=<admin> MYSQL_PWD=<password>] scripts/backup/schedule-evidence.sh
#   Saves the proof that the backup schedule runs: MySQL durability variables, crontab, the backup and binlog-archive logs
#   (every run with date, duration and size), the backups on disk with a checksum verification, the archived binary logs.
#   Evidence: docs/evidence/final/t07/schedule-<UTC time>.txt
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
EV="${EVIDENCE_DIR:-$REPO_ROOT/docs/evidence/final/t07}/schedule-$(date -u +%Y%m%dT%H%M%SZ).txt"
mkdir -p "$(dirname "$EV")"
main() {
  machine_header "Backup schedule evidence" "scripts/backup/schedule-evidence.sh"
  echo "== MySQL durability and binary log settings"
  my -t -e "SHOW VARIABLES WHERE Variable_name IN ('log_bin','binlog_format','gtid_mode','enforce_gtid_consistency','sync_binlog','innodb_flush_log_at_trx_commit','binlog_expire_logs_seconds','max_binlog_size')"
  echo "== config file (/etc/mysql/conf.d/souqly-durability.cnf)"; cat /etc/mysql/conf.d/souqly-durability.cnf 2>/dev/null || cat "$LIB_DIR/mysql-durability.cnf"
  echo; echo "== crontab -l"; (crontab -l 2>/dev/null || sudo -n crontab -l 2>/dev/null) || echo "(no crontab for this user)"
  echo; echo "== cron service"; systemctl is-active cron 2>/dev/null || service cron status 2>/dev/null | head -2
  echo; echo "== backup.log (full backups and binlog archive runs)"; cat "$LOG_FILE"
  echo; echo "== cron-binlog.log (output of the 15-minute job)"; cat "$BACKUP_ROOT/logs/cron-binlog.log" 2>/dev/null || true
  echo; echo "== full backups on disk (newest first) and checksum verification"
  ls -lh --time-style=long-iso "$BACKUP_ROOT"/full/ | sed 1d
  ( cd "$BACKUP_ROOT/full" && for f in $(ls -1t full-*.sql.gz | head -3); do sha256sum -c "$f.sha256"; done )
  echo; echo "== archived binary logs"; ls -lh --time-style=long-iso "$BACKUP_ROOT"/binlog/ | sed 1d | tail -25
  echo; echo "== binary logs on the server (SHOW BINARY LOGS)"; my -t -e "SHOW BINARY LOGS" | tail -12
  echo; echo "evidence: ${EV#$REPO_ROOT/}"
}
main 2>&1 | scrub | tee "$EV"
fix_owner "$EV"
