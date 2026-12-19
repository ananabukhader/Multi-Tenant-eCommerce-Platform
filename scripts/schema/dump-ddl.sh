#!/usr/bin/env bash
# Usage: MYSQL_USER=<admin> MYSQL_PWD=<password> scripts/schema/dump-ddl.sh [output.sql]
#   Writes docs/schema/full-ddl.sql (or the file given): SHOW CREATE TABLE of every table of shopdb and souqly_app,
#   with a header (date, machine, MySQL version, row counts). Run it on the demo machine after ALL migrations
#   (004 to 008, with the partitions of 007) to produce the final file.
#   Settings: MYSQL_HOST, MYSQL_TCP_PORT, ROW_COUNTS=estimate (as in scripts/perf).
set -euo pipefail
# shellcheck source=../perf/lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/../perf/lib.sh"

OUT="${1:-$REPO_ROOT/docs/schema/full-ddl.sql}"
mkdir -p "$(dirname "$OUT")"
TMP="$(mktemp)"
trap 'rm -f "$TMP"' EXIT

{
  machine_header "Full DDL of shopdb and souqly_app (SHOW CREATE TABLE of every table)" \
    "$(shown_command scripts/schema/dump-ddl.sh "${1:-}")" | sed 's/^/-- /; s/^-- $/--/'
  for db in shopdb souqly_app; do
    echo "-- ====================== database $db ======================"
    for t in $(sql -N -B -e "SELECT table_name FROM information_schema.tables WHERE table_schema = '$db' AND table_type = 'BASE TABLE' ORDER BY table_name"); do
      echo
      echo "-- $db.$t"
      sql -e "SHOW CREATE TABLE \`$db\`.\`$t\`\\G" | sed -n '/^Create Table: /,$p' | sed '1s/^Create Table: //'
      echo ";"
    done
    echo
  done
} > "$TMP"

mv "$TMP" "$OUT"
echo "written $OUT: $(grep -c '^CREATE TABLE' "$OUT") tables"
