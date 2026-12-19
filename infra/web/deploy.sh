#!/usr/bin/env bash
# Build the web client locally for the remote Docker host and transfer over SSH.
# Usage: infra/web/deploy.sh [user@host] [port]
set -euo pipefail

root=$(cd "$(dirname "$0")/../.." && pwd)
cd "$root/infra"
setting() {
  if [ -f .env ]; then
    docker compose --env-file .env -f docker-compose.yml config --environment |
      sed -n "s/^$1=//p"
  fi
}

# Keep the original SSH target variable working for existing deployments.
target=${1:-${REPTILE_SSH_TARGET:-$(setting REPTILE_SSH_TARGET)}}
target=${target:-${REPTILE_PI:-$(setting REPTILE_PI)}}
port=${2:-${REPTILE_PORT:-$(setting REPTILE_PORT)}}
dir=${REPTILE_DIR:-$(setting REPTILE_DIR)}
dir=${dir:-'~/reptile'}
if [[ -z $target || $target = -* || $port = *[!0-9]* || ! $dir =~ ^[~/a-zA-Z0-9._-]+$ ]]; then
  echo "usage: $0 [user@host] [port] (or set REPTILE_SSH_TARGET in infra/.env)" >&2
  exit 2
fi

platform=$(ssh "$target" "docker version --format '{{.Server.Os}}/{{.Server.Arch}}'")
image=reptile-web:latest
echo "==> Building $image for $platform"
docker buildx build --platform "$platform" -f web/Dockerfile -t "$image" --load "$root"

echo "==> Copying the image to $target"
docker save "$image" | gzip -1 | ssh "$target" 'gunzip | docker load'
ssh "$target" "mkdir -p $dir"
scp -q docker-compose.yml "$target:$dir/docker-compose.yml"
if [ -n "$port" ]; then
  ssh "$target" "cd $dir && touch .env && (grep -q '^REPTILE_PORT=' .env &&
    sed -i 's/^REPTILE_PORT=.*/REPTILE_PORT=$port/' .env ||
    echo REPTILE_PORT=$port >> .env)"
fi
ssh "$target" "cd $dir && docker compose up -d --no-build --wait && docker compose port web 8080"
