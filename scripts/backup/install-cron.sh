#!/usr/bin/env bash
# Usage: sudo scripts/backup/install-cron.sh
#   Installs the schedule in root's crontab (root logs in to MySQL through the socket, so no password is stored):
#   full backup every day at 02:00, binary log archive every 15 minutes. Also makes sure the cron service runs.
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "run as root (sudo)" >&2; exit 2; }
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
root="${BACKUP_ROOT:-/var/backups/souqly}"
mkdir -p "$root/logs"
tmp="$(mktemp)"
crontab -l 2>/dev/null | grep -v 'scripts/backup/' > "$tmp" || true
cat >> "$tmp" <<CRON
0 2 * * * BACKUP_ROOT=$root bash $here/full-backup.sh >> $root/logs/cron-full.log 2>&1
*/15 * * * * BACKUP_ROOT=$root bash $here/binlog-archive.sh >> $root/logs/cron-binlog.log 2>&1
CRON
crontab "$tmp"; rm -f "$tmp"
systemctl enable --now cron >/dev/null 2>&1 || service cron start
echo "crontab -l:"; crontab -l
