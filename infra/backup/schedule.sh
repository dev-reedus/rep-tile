#!/bin/sh
# One process sleeps until 02:15 UTC. The volume survives container replacement.
set -eu
set -o pipefail
umask 077
# Wait on a background sleep so SIGTERM during idle time exits promptly.
trap 'exit 0' TERM INT
pause() {
  sleep "$1" &
  wait "$!"
}
cd /schedule
repo=$(printf '%s' "$RESTIC_REPOSITORY" | sha256sum | cut -d' ' -f1)

record() {
  printf '%s\n' "$2" > "$1.tmp" || return 1
  mv "$1.tmp" "$1"
}

run_due() {
  if [ "$(cat "$repo.backup" 2>/dev/null || true)" != "$slot" ]; then
    backup-job backup || return 1
    record "$repo.backup" "$slot" || return 1
  fi
  if [ "$(cat "$repo.drill" 2>/dev/null || true)" != "$month" ]; then
    backup-job check || return 1
    # The helper has no network, production volumes or credentials.
    result=$(backup-job dump latest | socat -t 10800 STDIO UNIX-CONNECT:/drill/verify.sock) || return 1
    [ "$result" = 'Restore verified' ] || return 1
    echo "$result"
    record "$repo.drill" "$month" || return 1
  fi
  if [ -n "${BACKUP_HEARTBEAT_URL:-}" ]; then
    case "$BACKUP_HEARTBEAT_URL" in
      https://*) ;;
      *) echo 'Expected HTTPS for the backup monitor.' >&2; return 1 ;;
    esac
    case "$BACKUP_HEARTBEAT_URL" in *[!a-zA-Z0-9./_?=:%+-]*) return 1 ;; esac
    status=$(printf 'url = "%s"\n' "$BACKUP_HEARTBEAT_URL" |
      curl -q --config - -fs --max-time 20 -o /dev/null -w '%{http_code}') || return 1
    case "$status" in 2??) ;; *) return 1 ;; esac
  fi
  record "$repo.done" "$slot" || return 1
  echo "Backup cycle completed at $(date -u)"
}

while :; do
  now=$(date -u +%s)
  slot=$(( (now - 8100) / 86400 * 86400 + 8100 ))
  month=$(date -u -d "@$slot" +%Y-%m)
  if [ "$(cat "$repo.done" 2>/dev/null || true)" != "$slot" ]; then
    attempts=0
    until run_due; do
      attempts=$((attempts + 1))
      if [ "$attempts" -ge 4 ]; then
        echo 'Backup cycle failed after four attempts. Next attempt at the next daily slot.' >&2
        break
      fi
      echo 'Backup cycle failed. Retrying in 15 minutes.' >&2
      pause 900
    done
  fi
  delay=$(( slot + 86400 - $(date -u +%s) ))
  if [ "$delay" -gt 0 ]; then pause "$delay"; fi
done
