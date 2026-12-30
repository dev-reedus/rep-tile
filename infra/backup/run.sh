#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
umask 077
image=reptile-backup:17
# Inspect only the required fields. Never source the env file or print its values.
case "${1:-}" in
  init|snapshots|check|backup|verify|dump) ;;
  *) echo 'Usage: run.sh init | backup | snapshots | check | verify [ID] | dump ID' >&2; exit 2 ;;
esac
# shellcheck source=config.sh
. ./config.sh
if [[ $backup_fields == 0 ]]; then
  echo 'Remote backups disabled. No storage configured in infra/backup/.env.' >&2
  [[ $1 == backup ]] && exit 0
  exit 1
fi
# The switch pauses new backups only. Existing snapshots stay recoverable.
if [[ $backup_enabled == false && $1 == backup ]]; then
  echo 'Remote backups disabled by BACKUP_ENABLED=false in infra/backup/.env.' >&2
  exit 0
fi

# "dump" streams a decrypted database archive on stdout. Keep temporary
# recovery containers out of the daemon's configured log destination.
repository() {
  docker run --rm --log-driver none --env-file .env --cap-drop ALL --security-opt no-new-privileges \
    "$image" "$@"
}

case "${1:-}" in
  init|snapshots|check) repository "$1" ;;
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
    export REPTILE_BACKUP_ENV=../backup/.env REPTILE_BACKUP_NETWORK=default
    docker compose -f compose.yml -f ../backup/compose.yml run --rm -T --no-deps backup backup
    ;;
  verify)
    repository dump "${2:-latest}" |
      docker run --rm --log-driver none -i --network none --cap-drop ALL --security-opt no-new-privileges \
        "$image" verify
    ;;
  dump)
    if [[ -t 1 ]]; then
      echo 'Pipe the archive to pg_restore or redirect it to a protected file.' >&2
      exit 2
    fi
    repository dump "${2:?Specify a snapshot ID}"
    ;;
esac
