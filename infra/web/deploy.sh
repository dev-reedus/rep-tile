#!/usr/bin/env bash
# Builds the RepTile web image for arm64 on this machine and runs it on a
# Raspberry Pi over SSH. The Pi needs Docker with the compose plugin.
#
#   infra/web/deploy.sh [user@host] [port]
#
# Defaults come from infra/.env (see infra/.env.example): REPTILE_PI,
# REPTILE_PORT (8092, or the one used last time) and REPTILE_DIR (~/reptile).
# Arguments win over shell variables, which win over the file. Rerun to update.
set -euo pipefail

root=$(cd "$(dirname "$0")/../.." && pwd)
if [ -f "$root/infra/.env" ]; then
  shell_pi=${REPTILE_PI-} shell_port=${REPTILE_PORT-} shell_dir=${REPTILE_DIR-}
  # shellcheck disable=SC1091
  . "$root/infra/.env"
  REPTILE_PI=${shell_pi:-${REPTILE_PI-}}
  REPTILE_PORT=${shell_port:-${REPTILE_PORT-}}
  REPTILE_DIR=${shell_dir:-${REPTILE_DIR-}}
fi

target=${1:-${REPTILE_PI:-}}
if [ -z "$target" ]; then
  echo "usage: $0 [user@host] [port]  (or set REPTILE_PI in infra/.env)" >&2
  exit 2
fi
port=${2:-${REPTILE_PORT:-}}
image=reptile-web:latest
dir=${REPTILE_DIR:-'~/reptile'}

echo "==> Building $image for linux/arm64"
docker buildx build --platform linux/arm64 -f "$root/infra/web/Dockerfile" \
  -t "$image" --load "$root"

echo "==> Copying the image to $target"
docker save "$image" | gzip -1 | ssh "$target" 'gunzip | docker load'

echo "==> Starting it"
ssh "$target" "mkdir -p $dir"
scp -q "$root/infra/docker-compose.yml" "$target:$dir/docker-compose.yml"
if [ -n "$port" ]; then
  ssh "$target" "echo REPTILE_PORT=$port > $dir/.env"
fi
ssh "$target" "cd $dir && docker compose up -d --remove-orphans && docker image prune -f >/dev/null"

host=${target#*@}
used=$(ssh "$target" "cd $dir && docker compose port web 8080" | sed 's/.*://')
for _ in $(seq 1 20); do
  if curl -fsS "http://$host:$used/healthz" >/dev/null 2>&1; then
    echo "==> RepTile is up at http://$host:$used/"
    exit 0
  fi
  sleep 1
done
echo "!! Started, but http://$host:$used/healthz does not answer from here." >&2
exit 1
