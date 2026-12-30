#!/usr/bin/env bash
# Check the actual engine settings using only a disposable Compose project.
set -euo pipefail
cd "$(dirname "$0")"
work=$(mktemp -d)
export COMPOSE_PROJECT_NAME="reptile-logs-test-$(python3 -c 'import uuid; print(uuid.uuid4().hex)')"
export REPTILE_WEB_ENABLED=true REPTILE_API_ENABLED=false REPTILE_IMAGE_TAG=''
export REPTILE_MEDIA_PROVIDER=gymvisual REPTILE_OFFICIAL_WEB_DIR=''
unset REPTILE_LOG_MAX_SIZE REPTILE_LOG_MAX_FILES
cp check-logs.sh compose.sh "$work/"
cd "$work"
mkdir server
cat > docker-compose.yml <<'YAML'
services:
  web:
    image: alpine:3.20
    command: ["sleep", "180"]
    network_mode: none
    read_only: true
    cap_drop: [ALL]
    logging:
      driver: local
      options:
        max-size: "${REPTILE_LOG_MAX_SIZE:-10m}"
        max-file: "${REPTILE_LOG_MAX_FILES:-3}"
YAML
cp docker-compose.yml server/compose.yml
echo 'PRIVATE_VALUE=should-never-appear' > .env
cleanup() {
  docker compose down --timeout 1
  rm -rf "$work"
}
trap cleanup EXIT
expect_failure() {
  if ./check-logs.sh >result 2>&1; then echo 'Expected rotation check to fail.' >&2; exit 1; fi
  grep -q '^FAIL web' result
  ! grep -q should-never-appear result
}
expect_failure
docker compose up -d --wait
./check-logs.sh >result 2>&1
grep -q '3 files at 10m' result
if grep -q should-never-appear result; then exit 1; fi
./check-logs.sh --standalone
export REPTILE_LOG_MAX_SIZE=4m REPTILE_LOG_MAX_FILES=2
expect_failure
docker compose up -d --wait --timeout 1
./check-logs.sh | grep -F '2 files at 4m'
# Even a different driver with the same size limits should fail.
sed 's/driver: local/driver: json-file/' docker-compose.yml > updated.yml
mv updated.yml docker-compose.yml
docker compose up -d --wait --timeout 1
expect_failure
# Archive bytes must still reach a pipe with Docker logging disabled.
docker run --rm --log-driver none --network none --read-only --cap-drop ALL alpine:3.20 \
  printf 'synthetic archive' | grep -qx 'synthetic archive'
echo 'Log safeguards passed.'
