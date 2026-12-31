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
url="http://$(stack port server 3001)"
[[ $(curl -fsS "$url/health") == '{"status":"ok"}' ]]
[[ $(curl -sS -o /dev/null -w '%{http_code}' "$url/status") == 404 ]]
curl -fsS "$url/server/info?secret=private-marker" >/dev/null
report=$(./admin.sh status)
[[ $report == *'Total            2'* && $report != *private-marker* ]]
stack stop postgres
if report=$(./admin.sh status); then exit 1; fi
echo "$report"
[[ $report == *'API readiness    unavailable'* && $report == *'Total            2'* ]]
stack stop server
if ./admin.sh status; then exit 1; fi
