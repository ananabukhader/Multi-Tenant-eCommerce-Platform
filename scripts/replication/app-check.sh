#!/usr/bin/env bash
# Usage (run from the repository root; the API must be running with DEV_AUTH=true):
#   MYSQL_USER=<admin> MYSQL_PWD=<password> [BASE=http://localhost:4000] [DBPORT=3307] scripts/replication/app-check.sh <label>
# Checks that the application can place an order: health, add a product to the cart, checkout (POST /api/orders),
# then reads the database on DBPORT to confirm that a new order exists and the stock went down.
# Used twice in the failover drill: label "api-on-old-primary" (expected to fail, the old source is down) and
# label "api-on-new-primary" (API started with MYSQL_PORT=3307, expected HTTP 201). DEV_AUTH only, never in production.
# Evidence: docs/evidence/final/t08/.
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=../perf/lib.sh
. "$HERE/../perf/lib.sh"
BASE="${BASE:-http://localhost:4000}"; DBPORT="${DBPORT:-3307}"; LABEL="${1:-app}"
EV="$(evidence_file t08 "$LABEL" app)"
q() { mysql --protocol=TCP -h127.0.0.1 -P"$DBPORT" -u"$MYSQL_USER" -N -B "$@"; }
call() { curl -sS -m 20 -w '\nHTTP %{http_code}\n' "$@" 2>&1; }

{
  machine_header "Application check: checkout through the API ($BASE), database read on :$DBPORT" "$(shown_command "BASE=$BASE DBPORT=$DBPORT scripts/replication/app-check.sh $LABEL")"
  PID="$(q -e "SELECT id FROM shopdb.products WHERE store_id=1 AND is_active=1 AND stock_qty>5 ORDER BY id LIMIT 1")"
  ACC="$(q -e "SELECT id FROM souqly_app.accounts WHERE role='customer' AND is_active=1 ORDER BY id LIMIT 1")"
  echo "test data: product $PID (store 1), customer account $ACC"
  echo "## health"
  call "$BASE/api/health"
  echo "## before: max order id $(q -e 'SELECT MAX(id) FROM shopdb.orders'), stock of product $PID: $(q -e "SELECT stock_qty FROM shopdb.products WHERE id=$PID")"
  H="X-Dev-User: customer:$ACC"
  echo "## add to cart"
  call -X POST -H "$H" -H 'Content-Type: application/json' -d '{"quantity":1}' "$BASE/api/cart/items/$PID/increment"
  echo "## checkout"
  call -X POST -H "$H" -H 'Content-Type: application/json' -H "Idempotency-Key: t08-$(date +%s%N)" \
    -d '{"storeId":1,"shipping":{"city":"Nablus","countryCode":"PS","phone":"0599000000"}}' "$BASE/api/orders"
  echo "## after: max order id $(q -e 'SELECT MAX(id) FROM shopdb.orders'), stock of product $PID: $(q -e "SELECT stock_qty FROM shopdb.products WHERE id=$PID")"
  echo "evidence: ${EV#"$REPO_ROOT"/}"
} 2>&1 | tee "$EV"
