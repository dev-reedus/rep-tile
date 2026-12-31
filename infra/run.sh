#!/usr/bin/env bash
# Run the checked-out version. Opt into a fast-forward update with --pull.
# An optional web port is remembered in infra/.env.
set -euo pipefail

stop=0
pull=0
port=
for arg in "$@"; do
  case $arg in
    --stop) stop=1 ;;
    --pull) pull=1 ;;
    --no-pull) pull=0 ;;
    *[!0-9]*|"") echo "usage: $0 [--stop|--pull|--no-pull] [port]" >&2; exit 2 ;;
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

if [[ $stop == 1 && ( $pull == 1 || -n $port ) ]]; then
  echo "Use --stop by itself." >&2; exit 2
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

# When a deployment drops the backup overlay, stop only this project's
# labeled workers. Never remove unrelated orphans or their volumes.
stop_backups() {
  local project ids
  project=$("${compose[@]}" config | sed -n 's/^name: //p')
  [[ -n $project ]] || { echo 'Missing Compose project name.' >&2; exit 1; }
  ids=$("${docker[@]}" ps -aq --filter "label=com.docker.compose.project=$project" \
    --filter label=dev.reedus.reptile.backup=true --filter label=com.docker.compose.oneoff=False)
  if [[ -n $ids ]]; then
    while read -r id; do
      "${docker[@]}" stop "$id"
      # Discard stale environment variables when disabling backups. Keep named volumes.
      if [[ $stop == 0 ]]; then "${docker[@]}" rm -v "$id"; fi
    done <<< "$ids"
  fi
}

if [ "$stop" = 1 ]; then
  stop_backups
  exec "${compose[@]}" stop
fi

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
  runtime_password=$(compose_setting REPTILE_RUNTIME_PASSWORD)
  if [[ ! $runtime_password =~ ^[a-fA-F0-9]{64}$ || $runtime_password == "$(compose_setting REPTILE_DB_PASSWORD)" ]]; then
    echo 'Set a distinct 64-character hexadecimal runtime password.' >&2
    exit 2
  fi
  unset runtime_password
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

backup_fields=0
if [ "$api_enabled" = true ]; then
  # shellcheck source=backup/config.sh
  . ./backup/config.sh
fi
if [[ $backup_fields == 4 && $backup_enabled == true ]]; then
  echo '==> Enabling nightly encrypted backups'
  "${docker[@]}" build -t reptile-backup:17 backup
  export REPTILE_BACKUP_ENV=backup/.env REPTILE_BACKUP_NETWORK=database
  compose+=(-f backup/compose.yml)
  # Check storage before replacing any running services.
  "${compose[@]}" run --rm --no-deps -T backup ensure
else
  if [[ $backup_fields == 4 ]]; then echo '==> Backups disabled by BACKUP_ENABLED=false'; fi
  stop_backups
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

# Verify the engine's active limits after Compose has reconciled containers.
# shellcheck source=check-logs.sh
. ./check-logs.sh
check_log_rotation
