#!/usr/bin/env bash
# Isolated API project with a dynamically allocated loopback port.
set -euo pipefail
cd "$(dirname "$0")"
export COMPOSE_PROJECT_NAME="reptile-status-$(python3 -c 'import uuid; print(uuid.uuid4().hex)')"
export REPTILE_RUNTIME_PASSWORD=$(printf 'a%.0s' {1..64}) REPTILE_DB_PASSWORD=abcdef REPTILE_API_ENABLED=true REPTILE_WEB_ENABLED=false
export MAIL_FROM=test@example.test RESEND_API_KEY=test-only REPTILE_PROXY_NETWORK='' REPTILE_IMAGE_TAG=''
export REPTILE_API_PORT=0 MAIL_PROVIDER=resend REPTILE_TRUSTED_PROXIES='' REPTILE_CLIENT_IP_HEADER=''
export REPTILE_IMAGE_PREFIX=${1:?Specify the local image prefix}
image_tag=${2:?Specify the local image tag}
# CI build IDs only select the image for this test stack. The admin CLI uses
# the same project and service with its normal local-build settings.
stack() {
  REPTILE_IMAGE_TAG=$image_tag docker compose --env-file .env.example \
    -f compose.api.yml -f compose.image.server.yml "$@"
}
cleanup() { stack down -v; }
trap cleanup EXIT
stack up --no-build -d --wait --wait-timeout 60 server
report=$(./admin.sh status)
echo "$report"
[[ $report == *'API readiness    ready'* && $report == *'Last cleanup     successful'* ]]
[[ $report == *'Total            0'* ]]
probe=$(./admin.sh alert-probe)
[[ $probe == *'db 1'* && $probe == *'disk '* && $probe == *'"syncFailures":0'* ]]
report=$(./admin.sh db-status)
echo "$report"
[[ $report == *'matches checkout'* && $report == *'Cleanup age'* && $report == *'GiB free'* ]]
if ./admin.sh db-status unexpected; then exit 1; fi
sql() { stack exec -T postgres psql -X -qAt -v ON_ERROR_STOP=1 -U reptile -d reptile; }
for table in sync_rows users; do
  if sql <<< "SET ROLE reptile_monitor; SELECT * FROM $table LIMIT 0"; then exit 1; fi
done
[[ $(sql <<< "SELECT rolcanlogin FROM pg_roles WHERE rolname='reptile_monitor'") == f ]]
# Create a real lock wait without touching any application rows.
sql <<< "BEGIN; LOCK TABLE sync_rows IN ACCESS EXCLUSIVE MODE; SELECT pg_sleep(8) /* private-marker */" >/dev/null &
holder=$!
for _ in {1..20}; do
  [[ $(sql <<< "SELECT count(*) FROM pg_locks WHERE relation='sync_rows'::regclass AND granted AND mode='AccessExclusiveLock'") == 1 ]] && break
  sleep 0.1
done
sql <<< 'SELECT 1 FROM sync_rows LIMIT 0' >/dev/null &
waiter=$!
for _ in {1..20}; do
  [[ $(sql <<< "SELECT count(*) FROM pg_locks WHERE relation='sync_rows'::regclass AND NOT granted") == 1 ]] && break
  sleep 0.1
done
if report=$(./admin.sh db-status); then exit 1; fi
echo "$report"
[[ $report == *'Database report  incomplete'* ]]
wait "$holder"
wait "$waiter"
[[ $report == *'Blocked sessions 1'* && $report != *private-marker* ]]
url="http://$(stack port server 3001)"
[[ $(curl -fsS "$url/health") == '{"status":"ok"}' ]]
[[ $(curl -sS -o /dev/null -w '%{http_code}' "$url/status") == 404 ]]
curl -fsS "$url/server/info?secret=private-marker" >/dev/null
report=$(./admin.sh status)
[[ $report == *'Total            2'* && $report != *private-marker* ]]
[[ $(curl -sS -o /dev/null -w '%{http_code}' "$url/db-status") == 404 ]]
original=$(sql <<< 'SELECT checksum FROM schema_migrations WHERE version=1')
sql <<< "UPDATE schema_migrations SET checksum = 'private-marker' WHERE version = 1"
if report=$(./admin.sh db-status); then exit 1; fi
[[ $report == *'checkout mismatch'* && $report != *private-marker* ]]
[[ $original =~ ^[a-f0-9]{64}$ ]]
sql <<< "UPDATE schema_migrations SET checksum='$original' WHERE version=1"
stack stop postgres
if report=$(./admin.sh db-status); then exit 1; fi
[[ $report == *'PostgreSQL       unavailable'* && $report == *'Checkout disk'* ]]

if report=$(./admin.sh status); then exit 1; fi
echo "$report"
[[ $report == *'API readiness    unavailable'* && $report == *'Total            3'* ]]
stack stop server
if ./admin.sh status; then exit 1; fi
stack up --no-build -d --wait --wait-timeout 60 postgres
if report=$(./admin.sh db-status); then exit 1; fi
[[ $report == *'matches checkout'* && $report == *'API readiness    unavailable'* ]]
