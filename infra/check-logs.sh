#!/usr/bin/env bash
# Read-only. The launcher sources this with its exact Compose selection.
set -euo pipefail

check_log_rotation() {
  local limits size files services service ids id actual format failed=0
  # Filter in the pipe. Never print the Compose environment or inspect payload.
  limits=$("${compose[@]}" config --environment | sed -n -e '/^REPTILE_LOG_MAX_SIZE=/p' -e '/^REPTILE_LOG_MAX_FILES=/p')
  size=$(sed -n 's/^REPTILE_LOG_MAX_SIZE=//p' <<< "$limits")
  files=$(sed -n 's/^REPTILE_LOG_MAX_FILES=//p' <<< "$limits")
  size=${size:-10m}
  files=${files:-3}
  if [[ ! $size =~ ^[1-9][0-9]*[kKmMgG]$ || ! $files =~ ^[1-9][0-9]*$ ]]; then
    echo 'Invalid rotation limits. Use a size such as 10m and a positive file count.' >&2
    return 1
  fi
  services=$("${compose[@]}" config --services)
  [[ -n $services ]] || { echo 'No configured services.' >&2; return 1; }
  format='{{.State.Status}} {{.HostConfig.LogConfig.Type}} {{with .HostConfig.LogConfig.Config}}{{index . "max-size"}} {{index . "max-file"}}{{end}}'
  while read -r service; do
    if [[ $service == migrate ]]; then
      ids=$("${compose[@]}" ps -aq "$service")
    else
      ids=$("${compose[@]}" ps -q "$service")
    fi
    if [[ -z $ids ]]; then
      echo "FAIL $service has no running container." >&2
      failed=1
      continue
    fi
    while read -r id; do
      actual=$("${docker[@]}" container inspect --format "$format" "$id")
      if [[ $service == migrate && $actual == "exited local $size $files" &&
            $("${docker[@]}" container inspect --format '{{.State.ExitCode}}' "$id") == 0 ]]; then
        echo "OK migrate completed with local rotation ($files files at $size each)."
      elif [[ $actual == "running local $size $files" ]]; then
        echo "OK $service uses local rotation ($files files at $size each)."
      else
        echo "FAIL $service expected a running container with local rotation ($files files at $size each). Check for a stale container." >&2
        failed=1
      fi
    done <<< "$ids"
  done <<< "$services"
  return "$failed"
}

if [[ ${BASH_SOURCE[0]} != "$0" ]]; then return 0; fi
cd "$(dirname "$0")"
docker=(docker)
if [[ $# -gt 1 ]]; then echo 'Usage: infra/check-logs.sh [--standalone]' >&2; exit 2; fi
case "${1:-}" in
  --standalone)
    cd server
    compose=(docker compose -f compose.yml)
    ;;
  "")
    env_file=.env
    [[ -f $env_file ]] || env_file=.env.example
    # shellcheck source=compose.sh
    . ./compose.sh
    if [[ $api_enabled == true ]]; then
      # shellcheck source=backup/config.sh
      . ./backup/config.sh
      if [[ $backup_fields == 4 && $backup_enabled == true ]]; then
        export REPTILE_BACKUP_ENV=backup/.env REPTILE_BACKUP_NETWORK=database
        compose+=(-f backup/compose.yml)
      fi
    fi
    ;;
  *) echo 'Usage: infra/check-logs.sh [--standalone]' >&2; exit 2 ;;
esac
check_log_rotation
