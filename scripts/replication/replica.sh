#!/usr/bin/env bash
# Usage (run from the repository root):
#   sudo scripts/replication/replica.sh init     second mysqld on port 3307 (own datadir and config, server_id=2), empty
#   sudo env MYSQL_USER=<admin> MYSQL_PWD=<admin password> REPL_PASSWORD=<new replication password> \
#        scripts/replication/replica.sh seed     clone the source into it (CLONE plugin), start replication (GTID auto-position),
#                                                then read_only=ON and super_read_only=ON
#   MYSQL_USER=<admin> MYSQL_PWD=<password> scripts/replication/replica.sh status   evidence file in docs/evidence/final/t08/
#   sudo scripts/replication/replica.sh stop     stop the replica instance (the data stays)
#   sudo scripts/replication/replica.sh remove   stop it and delete its datadir and config
# The source is the normal MySQL on port 3306 with GTID on (scripts/backup/enable-binlog-gtid.sh). Passwords are read from
# the environment, never written to a file; the replication password is only passed to the SQL client.
set -euo pipefail

RPORT=3307
RDIR=/var/lib/mysql-replica
RCNF=/etc/mysql/replica.cnf
RSOCK=/var/run/mysqld/mysqld-replica.sock
RPID=/var/run/mysqld/mysqld-replica.pid
RLOG=/var/log/mysql/replica-error.log
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

need_root() { [ "$(id -u)" -eq 0 ] || { echo "run with sudo" >&2; exit 2; }; }
r_alive() { mysqladmin --socket="$RSOCK" -uroot ping >/dev/null 2>&1 || MYSQL_PWD="${MYSQL_PWD:-}" mysqladmin --socket="$RSOCK" -uroot ping >/dev/null 2>&1; }
r0() { env -u MYSQL_PWD mysql --socket="$RSOCK" -uroot "$@"; }   # before the clone: root without a password
r1() { mysql --socket="$RSOCK" -uroot "$@"; }                       # after the clone: root of the source (MYSQL_PWD)

wait_alive() { local i; for i in $(seq 1 90); do r_alive && return 0; sleep 2; done; echo "replica did not start, see $RLOG" >&2; return 1; }
start_replica() {
  install -d -o mysql -g mysql /var/log/mysql /var/run/mysqld
  touch "$RLOG"; chown mysql:mysql "$RLOG"
  setsid runuser -u mysql -- mysqld --defaults-file="$RCNF" > /dev/null 2>&1 < /dev/null &
  wait_alive
}
stop_replica() {
  if r_alive; then
    { r0 -e "SHUTDOWN" 2>/dev/null || r1 -e "SHUTDOWN" 2>/dev/null || true; }
    local i; for i in $(seq 1 60); do r_alive || return 0; sleep 1; done
  fi
}

write_cnf() {
  cat > "$RCNF" << CNF
# Second MySQL instance used as the replica (T08). Written by scripts/replication/replica.sh
[mysqld]
user                         = mysql
server_id                    = 2
port                         = $RPORT
bind_address                 = 127.0.0.1
mysqlx                       = OFF
datadir                      = $RDIR
socket                       = $RSOCK
pid_file                     = $RPID
log_error                    = $RLOG
gtid_mode                    = ON
enforce_gtid_consistency     = ON
log_bin                      = replica-binlog
log_replica_updates          = ON
binlog_format                = ROW
relay_log                    = replica-relay
replica_parallel_workers     = 4
replica_preserve_commit_order = ON
innodb_buffer_pool_size      = 512M
innodb_flush_log_at_trx_commit = 2
CNF
}

cmd_init() {
  need_root
  write_cnf
  if [ -d "$RDIR/mysql" ]; then echo "datadir $RDIR already exists, not initialising again"; else
    install -d -o mysql -g mysql -m 750 "$RDIR"
    install -d -o mysql -g mysql /var/log/mysql
    touch "$RLOG"; chown mysql:mysql "$RLOG"
    mysqld --defaults-file="$RCNF" --initialize-insecure --user=mysql
  fi
  r_alive && { echo "replica already running on port $RPORT"; } || start_replica
  r0 -t -e "SELECT @@server_id AS server_id, @@port AS port, @@datadir AS datadir, @@gtid_mode AS gtid_mode, @@read_only AS read_only" 2>/dev/null \
    || r1 -t -e "SELECT @@server_id AS server_id, @@port AS port, @@datadir AS datadir, @@gtid_mode AS gtid_mode, @@read_only AS read_only"
}

cmd_seed() {
  need_root
  : "${MYSQL_USER:?set MYSQL_USER}"; : "${MYSQL_PWD:?set MYSQL_PWD}"; : "${REPL_PASSWORD:?set REPL_PASSWORD}"
  case "$REPL_PASSWORD" in *[\'\\]*) echo "REPL_PASSWORD must not contain ' or \\" >&2; exit 2 ;; esac
  src() { mysql --protocol=TCP -h127.0.0.1 -P3306 -u"$MYSQL_USER" "$@"; }
  r_alive || { echo "replica is not running: run 'init' first" >&2; exit 2; }
  [ "$(src -N -B -e 'SELECT @@gtid_mode')" = "ON" ] || { echo "GTID is not ON on the source" >&2; exit 2; }

  echo "== source: replication user and clone plugin"
  src -e "INSTALL PLUGIN clone SONAME 'mysql_clone.so'" 2>/dev/null || true
  src -e "CREATE USER IF NOT EXISTS 'repl'@'127.0.0.1' IDENTIFIED BY '$REPL_PASSWORD'; ALTER USER 'repl'@'127.0.0.1' IDENTIFIED BY '$REPL_PASSWORD'; GRANT REPLICATION SLAVE, BACKUP_ADMIN ON *.* TO 'repl'@'127.0.0.1'"

  echo "== replica: clone the source (this replaces the data of the replica instance)"
  r0 -e "INSTALL PLUGIN clone SONAME 'mysql_clone.so'" 2>/dev/null || true
  r0 -e "SET GLOBAL clone_valid_donor_list = '127.0.0.1:3306'"
  r0 -e "CLONE INSTANCE FROM 'repl'@'127.0.0.1':3306 IDENTIFIED BY '$REPL_PASSWORD'" 2>&1 | sed "s/$REPL_PASSWORD/***/g" || true
  # the replica is not started by a supervisor, so it does not restart by itself after the clone: stop it and start it again
  sleep 5
  stop_replica
  start_replica

  echo "== replica: connect to the source and start replication (GTID auto-position)"
  r1 -e "STOP REPLICA; RESET REPLICA ALL" 2>/dev/null || true
  r1 -e "CHANGE REPLICATION SOURCE TO SOURCE_HOST='127.0.0.1', SOURCE_PORT=3306, SOURCE_USER='repl', SOURCE_PASSWORD='$REPL_PASSWORD', SOURCE_AUTO_POSITION=1, GET_SOURCE_PUBLIC_KEY=1; START REPLICA"
  r1 -e "SET PERSIST_ONLY read_only = ON; SET GLOBAL read_only = ON; SET GLOBAL super_read_only = ON" 2>/dev/null \
    || r1 -e "SET GLOBAL read_only = ON; SET GLOBAL super_read_only = ON"
  grep -q '^super_read_only' "$RCNF" || printf 'read_only                    = ON\nsuper_read_only              = ON\n' >> "$RCNF"
  sleep 3
  r1 -e "SHOW REPLICA STATUS\G" | grep -E "Replica_IO_Running|Replica_SQL_Running|Seconds_Behind_Source|Last_.*Error:|Source_Host|Source_Port|Auto_Position"
}

cmd_status() {
  # shellcheck source=../perf/lib.sh
  . "$HERE/../perf/lib.sh"
  local EV; EV="$(evidence_file t08 "${1:-replica}" status)"
  rep() { mysql --protocol=TCP -h127.0.0.1 -P"$RPORT" -u"$MYSQL_USER" "$@"; }
  {
    machine_header "Replication status: source :3306 -> replica :$RPORT (GTID)" "$(shown_command scripts/replication/replica.sh status)"
    echo "## replica"
    rep -t -e "SELECT @@server_id AS server_id, @@port AS port, @@read_only AS read_only, @@super_read_only AS super_read_only, @@gtid_mode AS gtid_mode, @@replica_parallel_workers AS parallel_workers"
    echo "## SHOW REPLICA STATUS (selected fields)"
    rep -e "SHOW REPLICA STATUS\G" | grep -E "Source_Host|Source_Port|Replica_IO_Running|Replica_SQL_Running|Seconds_Behind_Source|Last_IO_Error:|Last_SQL_Error:|Retrieved_Gtid_Set|Executed_Gtid_Set|Auto_Position"
    echo "## gtid_executed"
    echo "source:  $(sql -N -B -e 'SELECT @@global.gtid_executed')"
    echo "replica: $(rep -N -B -e 'SELECT @@global.gtid_executed')"
    echo "equal:   $([ "$(sql -N -B -e 'SELECT @@global.gtid_executed')" = "$(rep -N -B -e 'SELECT @@global.gtid_executed')" ] && echo YES || echo "NO (the replica is still applying)")"
    echo "## performance_schema.replication_applier_status_by_worker"
    rep -t -e "SELECT WORKER_ID, SERVICE_STATE, LAST_APPLIED_TRANSACTION, LAST_ERROR_NUMBER FROM performance_schema.replication_applier_status_by_worker"
    echo "evidence: ${EV#"$REPO_ROOT"/}"
  } 2>&1 | tee "$EV"
}

cmd_stop() { need_root; stop_replica; r_alive && echo "replica still running" || echo "replica stopped"; }
cmd_remove() { need_root; stop_replica; rm -rf "$RDIR" "$RCNF"; echo "replica removed (datadir and config deleted)"; }

case "${1:-}" in
  init) cmd_init ;;
  seed) cmd_seed ;;
  status) shift; cmd_status "$@" ;;
  stop) cmd_stop ;;
  remove) cmd_remove ;;
  *) sed -n '2,12p' "$0"; exit 2 ;;
esac
