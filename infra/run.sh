#!/usr/bin/env bash
# Run the checked-out version. Opt into a fast-forward update with --pull.
# An optional web port is remembered in infra/.env.
set -euo pipefail

pull=0
port=
for arg in "$@"; do
  case $arg in
    --pull) pull=1 ;;
    --no-pull) pull=0 ;;
    *[!0-9]*|"") echo "usage: $0 [--pull|--no-pull] [port]" >&2; exit 2 ;;
    *) port=$arg ;;
  esac
done

root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root"

docker=(docker)
if ! docker info >/dev/null 2>&1; then
  if command -v docker >/dev/null && sudo docker info >/dev/null 2>&1; then
    docker=(sudo docker)
  else
    echo "Docker is unavailable. Check your installation and daemon access." >&2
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

cd infra
env_file=.env
[ -f "$env_file" ] || (umask 077 && cp .env.example "$env_file")
# shellcheck source=compose.sh
. ./compose.sh

if [ -n "$port" ]; then
  if [ "$web_enabled" = false ]; then
    echo "The port argument applies to the web client. Use REPTILE_API_PORT for the API." >&2
    exit 2
  fi
  export REPTILE_PORT="$port"
  if grep -q '^REPTILE_PORT=' "$env_file"; then
    sed -i.bak "s/^REPTILE_PORT=.*/REPTILE_PORT=$port/" "$env_file" && rm -f "$env_file.bak"
  else
    echo "REPTILE_PORT=$port" >>"$env_file"
  fi
fi

if [ "$api_enabled" = true ]; then
  "${compose[@]}" config -q
  if [[ ! $(compose_setting REPTILE_DB_PASSWORD) =~ ^[a-fA-F0-9]+$ ]]; then
    echo "Set a hexadecimal database password." >&2
    exit 2
  fi
fi
if [ "$api_enabled" = true ] && [ "$web_enabled" = true ]; then
  web_host=$(compose_setting REPTILE_WEB_HOST)
  api_host=$(compose_setting REPTILE_API_HOST)
  for host in "$web_host" "$api_host"; do
    if [[ ! $host =~ ^[a-z0-9-]+(\.[a-z0-9-]+)+$ ]]; then
      echo "Use lowercase DNS hostnames without schemes, ports or paths." >&2
      exit 2
    fi
  done
  if [ "$web_host" = "$api_host" ]; then
    echo "Set distinct web and API hosts." >&2
    exit 2
  fi
fi

if [ -n "$image_tag" ]; then
  echo "==> Using RepTile images $image_tag"
  build_flag=--no-build
else
  build_flag=--build
fi
"${compose[@]}" up -d "$build_flag" --wait --wait-timeout 120
if [ "$web_enabled" = true ]; then
  echo "==> Web published on $("${compose[@]}" port web 8080)"
else
  # Stop an existing web service only after the backend has passed health checks.
  "${docker[@]}" compose --env-file "$env_file" -f docker-compose.yml stop web
fi
if [ "$api_enabled" = true ]; then
  if [ -n "$network" ]; then
    echo "==> API available at http://reptile-api:3001 on $network"
  else
    echo "==> API available at http://$("${compose[@]}" port server 3001)"
  fi
fi
