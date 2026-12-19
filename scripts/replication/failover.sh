#!/usr/bin/env bash
# Usage (run from the repository root; the replica must be running and caught up):
#   sudo env MYSQL_USER=<admin> MYSQL_PWD=<password> scripts/replication/failover.sh drill [label]
#       failover drill: stops the source (3306), promotes the replica (3307) to primary, measures the failover time,
#       checks that no committed transaction was lost and that the new primary accepts writes.
#   sudo env MYSQL_USER=<admin> MYSQL_PWD=<password> scripts/replication/failover.sh restore
#       back to normal: starts the source again and deletes the promoted instance (run replica.sh init + seed afterwards
#       to build a fresh replica). Anything written to the promoted instance after the drill is discarded.
# Optional env: SOURCE_SERVICE=mysql (systemd/service name of the source). Evidence: docs/evidence/final/t08/.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RPORT=3307
RCNF=/etc/mysql/replica.cnf
SVC="${SOURCE_SERVICE:-mysql}"
[ "$(id -u)" -eq 0 ] || { echo "run with sudo env MYSQL_USER=... MYSQL_PWD=... (see usage)" >&2; exit 2; }
: "${MYSQL_USER:?set MYSQL_USER}"; : "${MYSQL_PWD:?set MYSQL_PWD}"
rep() { mysql --protocol=TCP -h127.0.0.1 -P"$RPORT" -u"$MYSQL_USER" "$@"; }
ms() { date +%s%3N; }
svc() { systemctl "$1" "$SVC" 2>/dev/null || service "$SVC" "$1"; }

cmd_drill() {
  # shellcheck source=../perf/lib.sh
  . "$HERE/../perf/lib.sh"
  local EV; EV="$(evidence_file t08 "${1:-lab}" failover)"
  {
    machine_header "Failover drill: source :3306 stopped, replica :$RPORT promoted" "$(shown_command scripts/replication/failover.sh drill)"
    echo "## 1. before: replica must be healthy and caught up"
    local io; io="$(rep -e 'SHOW REPLICA STATUS\G' | awk '/Replica_IO_Running:/ {print $2}')"
    [ "$io" = "Yes" ] || { echo "replica is not running replication, abort"; exit 1; }
    sql -e "CREATE DATABASE IF NOT EXISTS t08_probe; CREATE TABLE IF NOT EXISTS t08_probe.ping (id INT AUTO_INCREMENT PRIMARY KEY, note VARCHAR(40), at DATETIME(6));
            INSERT INTO t08_probe.ping (note, at) VALUES ('before failover (source)', NOW(6))"
    local SRC_GTID; SRC_GTID="$(sql -N -B -e 'SELECT @@global.gtid_executed' | tr -d '\n')"
    rep -N -B -e "SELECT WAIT_FOR_EXECUTED_GTID_SET('$SRC_GTID', 30)" > /dev/null
    local ORDERS_BEFORE; ORDERS_BEFORE="$(sql -N -B -e 'SELECT COUNT(*) FROM shopdb.orders')"
    echo "source gtid_executed:  $SRC_GTID"
    echo "replica gtid_executed: $(rep -N -B -e 'SELECT @@global.gtid_executed')"
    echo "shopdb.orders on the source: $ORDERS_BEFORE"

    echo "## 2. the outage: stop the source"
    local T0; T0="$(ms)"
    svc stop
    local T1; T1="$(ms)"
    echo "source stopped (service stop took $(( T1 - T0 )) ms)"
    if mysqladmin --protocol=TCP -h127.0.0.1 -P3306 -u"$MYSQL_USER" ping >/dev/null 2>&1; then echo "source still answers, abort"; exit 1; fi
    echo "source on :3306 no longer answers"

    echo "## 3. promote the replica (this is the failover; timer starts when the source is down)"
    local TP0; TP0="$(ms)"
    rep -N -B -e "SELECT WAIT_FOR_EXECUTED_GTID_SET(RECEIVED_TRANSACTION_SET, 30) FROM performance_schema.replication_connection_status" > /dev/null 2>&1 || true
    rep -e "STOP REPLICA; RESET REPLICA ALL; SET GLOBAL super_read_only = OFF; SET GLOBAL read_only = OFF"
    sed -i '/^read_only /d;/^super_read_only /d' "$RCNF"
    rep -e "INSERT INTO t08_probe.ping (note, at) VALUES ('after failover (new primary)', NOW(6))"
    local TP1; TP1="$(ms)"
    echo "FAILOVER TIME (source down -> new primary accepts a write): $(( TP1 - TP0 )) ms"

    echo "## 4. checks on the new primary (port $RPORT)"
    rep -t -e "SELECT @@port AS port, @@read_only AS read_only, @@super_read_only AS super_read_only, @@gtid_mode AS gtid_mode"
    echo "transactions of the old source missing on the new primary (GTID_SUBTRACT, empty = none lost):"
    rep -N -B -e "SELECT CONCAT('[', GTID_SUBTRACT('$SRC_GTID', @@global.gtid_executed), ']')"
    echo "shopdb.orders on the new primary: $(rep -N -B -e 'SELECT COUNT(*) FROM shopdb.orders')   (before: $ORDERS_BEFORE)"
    rep -t -e "SELECT id, note, at FROM t08_probe.ping ORDER BY id DESC LIMIT 3"
    echo "## SUMMARY"
    echo "failover time: $(( TP1 - TP0 )) ms; orders before/after: $ORDERS_BEFORE / $(rep -N -B -e 'SELECT COUNT(*) FROM shopdb.orders'); lost transactions: see the GTID_SUBTRACT line above"
    echo "to run the application against it: DB port 3307 (see the T08 summary). To go back: scripts/replication/failover.sh restore"
    echo "evidence: ${EV#"$REPO_ROOT"/}"
  } 2>&1 | tee "$EV"
  chown "${SUDO_USER:-root}": "$EV" 2>/dev/null || true
}

cmd_restore() {
  svc start
  for _ in $(seq 1 60); do mysqladmin --protocol=TCP -h127.0.0.1 -P3306 -u"$MYSQL_USER" ping >/dev/null 2>&1 && break; sleep 2; done
  mysqladmin --protocol=TCP -h127.0.0.1 -P3306 -u"$MYSQL_USER" ping
  "$HERE/replica.sh" remove
  echo "source is back on :3306. Build a fresh replica with: sudo scripts/replication/replica.sh init, then seed"
}

case "${1:-}" in
  drill) shift; cmd_drill "$@" ;;
  restore) cmd_restore ;;
  *) sed -n '2,10p' "$0"; exit 2 ;;
esac
