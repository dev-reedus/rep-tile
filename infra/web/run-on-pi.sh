#!/usr/bin/env bash
# Builds and runs RepTile on this Raspberry Pi, from this git checkout.
# First time:
#
#   git clone https://github.com/dev-reedus/rep-tile.git
#   rep-tile/infra/web/run-on-pi.sh [port]
#
# Rerun to update: it pulls the latest commit, rebuilds and restarts.
# --no-pull builds what is checked out. The port comes from the argument,
# then REPTILE_PORT, then infra/.env, then 8092; a port given as an argument
# is saved in infra/.env for the next run. Uses sudo for Docker if this user
# is not in the docker group.
set -euo pipefail

pull=1
port=
for arg in "$@"; do
  case $arg in
    --no-pull) pull=0 ;;
    [0-9]*) port=$arg ;;
    *) echo "usage: $0 [--no-pull] [port]" >&2; exit 2 ;;
  esac
done

root=$(cd "$(dirname "$0")/../.." && pwd)
cd "$root"

case $(uname -m) in
  aarch64 | arm64 | x86_64) ;;
  *) echo "!! $(uname -m) is not supported: use a 64-bit OS." >&2; exit 1 ;;
esac

docker=(docker)
if ! docker info >/dev/null 2>&1; then
  if command -v docker >/dev/null && sudo docker info >/dev/null 2>&1; then
    docker=(sudo docker)
  else
    echo "!! Docker is not running or not installed:" >&2
    echo "   curl -fsSL https://get.docker.com | sh" >&2
    exit 1
  fi
fi
if ! "${docker[@]}" compose version >/dev/null 2>&1; then
  echo "!! The docker compose plugin is missing." >&2
  exit 1
fi

if [ "$pull" = 1 ]; then
  echo "==> Pulling the latest commit"
  git pull --ff-only
fi

env_file=infra/.env
[ -f "$env_file" ] || cp infra/.env.example "$env_file"
if [ -n "$port" ]; then
  if grep -q '^REPTILE_PORT=' "$env_file"; then
    sed -i.bak "s/^REPTILE_PORT=.*/REPTILE_PORT=$port/" "$env_file" && rm -f "$env_file.bak"
  else
    echo "REPTILE_PORT=$port" >>"$env_file"
  fi
fi

echo "==> Building reptile-web:latest (a few minutes on a Pi)"
"${docker[@]}" build -f infra/web/Dockerfile -t reptile-web:latest .

echo "==> Starting it"
"${docker[@]}" compose -f infra/docker-compose.yml up -d --remove-orphans
"${docker[@]}" image prune -f >/dev/null

for _ in $(seq 1 30); do
  status=$("${docker[@]}" inspect --format '{{.State.Health.Status}}' reptile-web-1 2>/dev/null || true)
  if [ "$status" = healthy ]; then
    used=$("${docker[@]}" compose -f infra/docker-compose.yml port web 8080 | sed 's/.*://')
    name=$(hostname)
    echo "==> RepTile is up at http://${name%.local}.local:$used/"
    ip=$(hostname -I 2>/dev/null | awk '{print $1}' || true)
    if [ -n "$ip" ]; then echo "    or http://$ip:$used/"; fi
    exit 0
  fi
  sleep 1
done
echo "!! Started, but the container is not healthy: ${docker[*]} compose -f infra/docker-compose.yml logs" >&2
exit 1
