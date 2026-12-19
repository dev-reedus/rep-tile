#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
image=reptile-backup:17

repository() {
  docker run --rm --env-file .env --cap-drop ALL --security-opt no-new-privileges \
    "$image" "$@"
}

case "${1:-}" in
  init|snapshots) repository "$1" ;;
  backup)
    cd ..
    if [ -f .env ]; then
      docker=(docker)
      # shellcheck source=../compose.sh
      . ./compose.sh
      if [ "$api_enabled" = true ]; then
        export REPTILE_BACKUP_ENV=backup/.env REPTILE_BACKUP_NETWORK=database
        exec "${compose[@]}" -f backup/compose.yml run --rm -T --no-deps backup backup
      fi
    fi
    cd server
    docker compose -f compose.yml -f ../backup/compose.yml run --rm -T --no-deps backup backup
    ;;
  verify)
    repository dump "${2:-latest}" |
      docker run --rm -i --network none --cap-drop ALL --security-opt no-new-privileges \
        "$image" verify
    ;;
  dump)
    if [[ -t 1 ]]; then
      echo 'Pipe the archive to pg_restore or redirect it to a protected file.' >&2
      exit 2
    fi
    repository dump "${2:?Specify a snapshot ID}"
    ;;
  *) echo 'Usage: run.sh init | backup | snapshots | verify [ID] | dump ID' >&2; exit 2 ;;
esac
