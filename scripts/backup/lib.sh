#!/usr/bin/env bash
# Shared helpers for scripts/backup (sourced, not run directly).
# Connection: MYSQL_USER (default root). As root on the same machine the socket login needs no password (used by cron).
# With another account pass the password per command: MYSQL_USER=<admin> MYSQL_PWD=<password> scripts/backup/<script>.sh
# MYSQL_HOST (TCP instead of the socket), MYSQL_TCP_PORT, MYSQL_SOCKET, BACKUP_ROOT (default /var/backups/souqly),
# BACKUP_DBS (default "shopdb souqly_app"), KEEP_FULL (7).

MYSQL_USER="${MYSQL_USER:-root}"
# Default backup folder: /var/backups/souqly (root, used by cron); a normal user without write access there gets ~/souqly-backups
if [ -z "${BACKUP_ROOT:-}" ]; then
  if [ -w /var/backups/souqly ] || [ "$(id -u)" -eq 0 ]; then BACKUP_ROOT=/var/backups/souqly; else BACKUP_ROOT="$HOME/souqly-backups"; fi
fi
BACKUP_DBS="${BACKUP_DBS:-shopdb souqly_app}"
KEEP_FULL="${KEEP_FULL:-7}"
LIB_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$LIB_DIR/../.." && pwd)"
CONN=(-u "$MYSQL_USER")
if [ -n "${MYSQL_HOST:-}" ]; then
  CONN+=(--protocol=TCP -h "$MYSQL_HOST" -P "${MYSQL_TCP_PORT:-3306}")
else
  CONN+=(--socket="${MYSQL_SOCKET:-/var/run/mysqld/mysqld.sock}")
fi
[ -n "${MYSQL_PWD:-}" ] && export MYSQL_PWD

mkdir -p "$BACKUP_ROOT/full" "$BACKUP_ROOT/binlog" "$BACKUP_ROOT/logs"
LOG_FILE="$BACKUP_ROOT/logs/backup.log"

my()  { mysql "${CONN[@]}" "$@"; }
my1() { mysql "${CONN[@]}" -N -B -e "$1"; }
log() { printf '%s %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" | tee -a "$LOG_FILE"; }

# ---- evidence helpers ----
now() { date +%s.%N; }
elapsed() { awk -v a="$1" -v b="$(now)" 'BEGIN { printf "%.1f", b - a }'; }
machine_header() { # title command
  echo "# $1"
  echo "date_utc:        $(date -u '+%Y-%m-%d %H:%M:%S')"
  echo "date_local:      $(date '+%Y-%m-%d %H:%M:%S %z')"
  echo "command:         $2"
  echo "cpu:             $(grep -m1 'model name' /proc/cpuinfo | cut -d: -f2 | sed 's/^ *//'), $(nproc) logical CPUs"
  echo "ram_given_to_wsl: $(awk '/MemTotal/ {printf "%d MB total, ", $2/1024} /MemAvailable/ {printf "%d MB available", $2/1024}' /proc/meminfo)"
  echo "os:              $(uname -sr)"
  echo "mysql_version:   $(my1 'SELECT VERSION()')"
  echo "buffer_pool_mb:  $(my1 'SELECT @@innodb_buffer_pool_size/1048576')"
  echo "durability:      $(my1 'SELECT CONCAT("gtid_mode=",@@gtid_mode," binlog_format=",@@binlog_format," sync_binlog=",@@sync_binlog," flush_log_at_trx_commit=",@@innodb_flush_log_at_trx_commit," binlog_expire_logs_seconds=",@@binlog_expire_logs_seconds)')"
  echo "row_counts (exact COUNT(*)):"
  local t
  for t in $(my -N -B -e "SELECT CONCAT(table_schema, '.', table_name) FROM information_schema.tables WHERE table_schema IN ('shopdb','souqly_app') AND table_type = 'BASE TABLE' ORDER BY table_schema, table_name"); do
    echo "  $t $(my1 "SELECT COUNT(*) FROM $t")"
  done
  echo
}

# ---- paths in output: relative to the repository or ~, never an absolute home path ----
scrub() { sed -e "s#$REPO_ROOT/##g" -e "s#$REPO_ROOT#<repo>#g" -e "s#$HOME#~#g"; }
# when run with sudo, give the evidence file back to the owner of the repository
fix_owner() { if [ "$(id -u)" -eq 0 ]; then chown --reference="$REPO_ROOT" "$@" 2>/dev/null || true; fi; }
