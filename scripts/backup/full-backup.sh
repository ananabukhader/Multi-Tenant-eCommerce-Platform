#!/usr/bin/env bash
# Usage: [MYSQL_USER=<admin> MYSQL_PWD=<password>] scripts/backup/full-backup.sh
#   Consistent logical backup of shopdb and souqly_app (mysqldump --single-transaction --source-data=2 --routines --triggers
#   --events --set-gtid-purged=ON), gzip, timestamped, SHA-256 checksum, a .info file with the binlog position, keeps the
#   last KEEP_FULL (7) backups. Writes to $BACKUP_ROOT/full and logs duration and size to $BACKUP_ROOT/logs/backup.log.
#   mysqlsh (util.dumpInstance) is used instead when USE_MYSQLSH=1 and it is installed.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

ts="$(date +%Y%m%d-%H%M%S)"
out="$BACKUP_ROOT/full/full-$ts.sql.gz"
start=$(date +%s)
log "START full backup of: $BACKUP_DBS -> $out"

if [ "${USE_MYSQLSH:-0}" = "1" ] && command -v mysqlsh >/dev/null; then
  dir="$BACKUP_ROOT/full/shell-$ts"
  mysqlsh --uri "${MYSQL_USER}@localhost" --js -e "util.dumpSchemas([$(printf '"%s",' $BACKUP_DBS | sed 's/,$//')], '$dir', {threads: ${THREADS:-4}})"
  log "OK mysqlsh dump $dir seconds=$(( $(date +%s) - start )) bytes=$(du -sb "$dir" | cut -f1)"
  exit 0
fi

set +e
mysqldump "${CONN[@]}" --single-transaction --source-data=2 --routines --triggers --events \
  --set-gtid-purged=ON --databases $BACKUP_DBS | gzip -"${GZIP_LEVEL:-3}" > "$out.partial"
rc=("${PIPESTATUS[@]}")
set -e
if [ "${rc[0]}" -ne 0 ] || [ "${rc[1]}" -ne 0 ]; then
  rm -f "$out.partial"
  log "FAILED full backup (mysqldump exit ${rc[0]}, gzip exit ${rc[1]})"
  exit 1
fi
mv "$out.partial" "$out"
( cd "$BACKUP_ROOT/full" && sha256sum "full-$ts.sql.gz" > "full-$ts.sql.gz.sha256" )

# binlog coordinates and GTID set stored in the dump header
{
  zcat "$out" | head -80 | grep -E "CHANGE (MASTER|REPLICATION SOURCE) TO|GTID_PURGED" | sed 's/^-- //'
} > "$BACKUP_ROOT/full/full-$ts.info" || true

secs=$(( $(date +%s) - start ))
bytes=$(stat -c %s "$out")
log "OK full backup file=$out bytes=$bytes seconds=$secs sha256=$(cut -d' ' -f1 "$out.sha256")"

# keep the last KEEP_FULL backups
ls -1t "$BACKUP_ROOT"/full/full-*.sql.gz 2>/dev/null | tail -n +$((KEEP_FULL + 1)) | while read -r old; do
  rm -f "$old" "$old.sha256" "${old%.sql.gz}.info"
  log "removed old backup $old"
done
