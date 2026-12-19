#!/usr/bin/env bash
# Usage: [MYSQL_USER=<admin> MYSQL_PWD=<password>] scripts/backup/binlog-archive.sh
#   FLUSH BINARY LOGS, then copies every closed binary log that is not yet archived to $BACKUP_ROOT/binlog
#   (copied from the data directory when readable, otherwise read over the MySQL protocol with
#   mysqlbinlog --read-from-remote-server). Archived copies older than ARCHIVE_DAYS (8) are removed. Run every 15 minutes by cron.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

dest="$BACKUP_ROOT/binlog"
my -e "FLUSH BINARY LOGS"
datadir="$(dirname "$(my1 "SELECT @@log_bin_basename")")"
active="$(my1 "SHOW BINARY LOGS" | tail -1 | cut -f1)"
copied=0; kept=0
while IFS=$'\t' read -r name size _; do
  [ "$name" = "$active" ] && continue
  if [ -f "$dest/$name" ] && [ "$(stat -c %s "$dest/$name")" -eq "$size" ]; then kept=$((kept + 1)); continue; fi
  rm -f "$dest/$name"
  if [ -r "$datadir/$name" ]; then
    cp -p "$datadir/$name" "$dest/$name"
  else
    mysqlbinlog "${CONN[@]}" --read-from-remote-server --raw --result-file="$dest/" "$name"
  fi
  [ "$(stat -c %s "$dest/$name")" -eq "$size" ] || { log "FAILED binlog archive: $name size mismatch"; exit 1; }
  copied=$((copied + 1))
done < <(my1 "SHOW BINARY LOGS")
find "$dest" -name 'binlog.*' -mtime +"${ARCHIVE_DAYS:-8}" -delete
log "OK binlog archive copied=$copied already_archived=$kept active=$active total_files=$(ls "$dest" | wc -l)"
