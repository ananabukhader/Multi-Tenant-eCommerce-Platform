#!/usr/bin/env bash
# Shared helpers for scripts/perf. Sourced by the other scripts, not meant to be run directly.
#
# Environment (read from the command line, nothing is stored in a file):
#   MYSQL_USER   admin account (required)
#   MYSQL_PWD    its password (required, pass it per command)
#   MYSQL_HOST   default 127.0.0.1        MYSQL_TCP_PORT  default 3306
#   MYSQL_DB     default shopdb           KIT_DIR         default ~/db102-capstone-kit
#   ROW_COUNTS   exact (default) | estimate   (estimate = information_schema, no table scan)

if [ -z "${MYSQL_USER:-}" ] || [ -z "${MYSQL_PWD:-}" ]; then
  echo "error: set MYSQL_USER and MYSQL_PWD on the command line (the password is never written to a file)" >&2
  exit 2
fi

MYSQL_HOST="${MYSQL_HOST:-127.0.0.1}"
MYSQL_TCP_PORT="${MYSQL_TCP_PORT:-3306}"
MYSQL_DB="${MYSQL_DB:-shopdb}"
KIT_DIR="${KIT_DIR:-$HOME/db102-capstone-kit}"
export MYSQL_HOST MYSQL_TCP_PORT MYSQL_PWD

case "$MYSQL_DB" in
  "" | *[!A-Za-z0-9_]*) echo "error: MYSQL_DB must contain only letters, digits and underscores" >&2; exit 2 ;;
esac

PERF_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$PERF_DIR/../.." && pwd)"
EVIDENCE_ROOT="${EVIDENCE_ROOT:-$REPO_ROOT/docs/evidence/final}"
STAMP="${STAMP:-$(date -u +%Y%m%dT%H%M%SZ)}"

# mysql client with connection settings taken from the environment
sql() { mysql --protocol=TCP -h "$MYSQL_HOST" -P "$MYSQL_TCP_PORT" -u "$MYSQL_USER" "$@"; }
# one value / plain rows (no header, tab separated) from the target database
q1() { sql -N -B "$MYSQL_DB" -e "$1"; }

# median of the numbers given as arguments (ignores anything that is not a number)
median() {
  printf '%s\n' "$@" | grep -E '^[0-9.]+([eE][-+]?[0-9]+)?$' | sort -g |
    awk '{a[NR]=$1} END {if (NR==0) print "NA"; else if (NR%2) print a[(NR+1)/2]; else print (a[NR/2]+a[NR/2+1])/2}'
}

evidence_file() { # area label kind -> path (creates the directory)
  mkdir -p "$EVIDENCE_ROOT/$1"
  echo "$EVIDENCE_ROOT/$1/$2-$3-$STAMP.txt"
}

# command line as shown in the evidence files: the password is masked
shown_command() { echo "MYSQL_USER=$MYSQL_USER MYSQL_PWD=*** MYSQL_HOST=$MYSQL_HOST MYSQL_DB=$MYSQL_DB $*"; }

cpu_model() {
  local m
  m="$(lscpu 2>/dev/null | sed -n 's/^Model name:[[:space:]]*//p' | head -1)"
  [ -n "$m" ] || m="$(sed -n 's/^model name[[:space:]]*:[[:space:]]*//p' /proc/cpuinfo | head -1)"
  echo "${m:-unknown}" | sed "s/[[:space:]]*$//"
}

print_row_counts() {
  local t t0
  # run-full.sh counts once and shares the text with the scripts it starts (an exact count of events is slow)
  if [ -n "${ROW_COUNTS_CACHE:-}" ]; then printf '%s\n' "$ROW_COUNTS_CACHE"; return; fi
  t0=$(date +%s)
  if [ "${ROW_COUNTS:-exact}" = "exact" ]; then
    echo "row_counts (exact COUNT(*)):"
    for t in tenants stores products customers orders order_items payments events; do
      printf '  %-12s %s\n' "$t" "$(q1 "SELECT COUNT(*) FROM $t")"
    done
    echo "  (counting took $(( $(date +%s) - t0 )) s)"
  else
    echo "row_counts (estimate from information_schema.tables):"
    sql -N -B -e "SELECT CONCAT('  ', RPAD(table_name, 12, ' '), ' ', table_rows) FROM information_schema.tables WHERE table_schema = '$MYSQL_DB' AND table_name IN ('tenants','stores','products','customers','orders','order_items','payments','events') ORDER BY table_name"
  fi
}

# header block of every evidence file: date, command, machine, MySQL, row counts
machine_header() { # title, command text
  echo "# $1"
  echo "date_utc:        $(date -u '+%Y-%m-%d %H:%M:%S')"
  echo "date_local:      $(date '+%Y-%m-%d %H:%M:%S %z')"
  echo "command:         $2"
  echo "database:        $MYSQL_DB on $MYSQL_HOST:$MYSQL_TCP_PORT"
  echo "cpu:             $(cpu_model), $(nproc) logical CPUs"
  echo "ram_given_to_wsl: $(awk '/MemTotal/ {printf "%d MB total", $2/1024}' /proc/meminfo), $(awk '/MemAvailable/ {printf "%d MB available", $2/1024}' /proc/meminfo)"
  echo "os:              $(uname -sr)"
  sql -N -B -e "SELECT CONCAT('mysql_version:   ', VERSION());
                SELECT CONCAT('buffer_pool_mb:  ', ROUND(@@innodb_buffer_pool_size/1048576));
                SELECT CONCAT('flush_log_at_trx_commit: ', @@innodb_flush_log_at_trx_commit, '   isolation: ', @@transaction_isolation);
                SELECT CONCAT('server_uptime_s: ', VARIABLE_VALUE) FROM performance_schema.global_status WHERE VARIABLE_NAME = 'Uptime'"
  print_row_counts
  echo
}

server_uptime() { q1 "SELECT VARIABLE_VALUE FROM performance_schema.global_status WHERE VARIABLE_NAME = 'Uptime'"; }
