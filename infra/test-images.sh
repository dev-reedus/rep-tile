#!/usr/bin/env bash
# Smoke-test local images before publishing. No registry or email credentials needed.
set -euo pipefail
web=$1/web:$2
server=$1/server:$2
docker run --rm --network none "$server" node -e "require('@node-rs/argon2').hashSync('test')"

bash "$(dirname "$0")/test-status.sh" "$1" "$2"
bash "$(dirname "$0")/test-roles.sh" "$1" "$2"

container=
cleanup() {
  if [ -n "$container" ]; then docker rm -f "$container" >/dev/null; fi
}
trap cleanup EXIT
fetch() {
  docker exec "$container" wget -qO- "http://127.0.0.1:8080/$1"
}
for origin in '' https://api.example.com; do
  container=$(docker run -d --read-only --tmpfs /tmp --cap-drop ALL \
    -e REPTILE_API_ORIGIN="$origin" --network none "$web")
  for _ in {1..30}; do
    if fetch healthz >/dev/null 2>&1; then break; fi
    sleep 1
  done
  if ! fetch healthz >/dev/null; then
    docker logs "$container" >&2
    exit 1
  fi
  html=$(fetch '')
  [[ "$html" == "$(fetch history)" ]]
  for page in privacy delete-account it/privacy it/delete-account; do
    [[ "$(fetch "$page")" == "$(fetch "$page.html")" ]]
    [[ "$(fetch "$page")" == *"<h1>"* ]]
  done
  revision=$(docker exec "$container" md5sum /tmp/index.html | cut -d' ' -f1)
  [[ "$(fetch sw.js)" == *"$revision"* ]]
  if [ -n "$origin" ]; then
    [[ "$html" == *"name=\"reptile-api\" content=\"$origin\""* ]]
    [[ "$revision" != "$offline_revision" ]]
  else
    [[ "$html" != *reptile-api* ]]
    offline_revision=$revision
  fi
  cleanup
  container=
done
