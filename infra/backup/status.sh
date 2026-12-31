#!/bin/sh
# Read scheduler state only. Never invoke restic or print marker contents.
set -eu
set -o pipefail
cd /schedule
repo=$(printf '%s' "$RESTIC_REPOSITORY" | sha256sum | cut -d' ' -f1)
now=$(date -u +%s)
slot=$(( (now - 8100) / 86400 * 86400 + 8100 ))
# Allow an hour for normal completion and the three 15-minute retry delays.
previous=$((slot - 86400))
if [ "$((now - slot))" -ge 3600 ]; then previous=$slot; fi
overall=healthy
mode=${1:-}

report() {
  label=$1
  marker="$repo.$2"
  failure="$marker.failed"
  # Before separate retries, .backup guaranteed both upload and prune.
  if [ "$2" = snapshot ] && [ ! -e "$marker" ]; then marker="$repo.backup"; fi
  last=none
  state='never run'
  if [ -f "$marker" ]; then
    value=$(cat "$marker")
    last=$(date -u -r "$marker" '+%Y-%m-%d %H:%M UTC')
    if [ "$value" = "$3" ] || [ "$value" = "$4" ]; then
      state=healthy
    else
      state=stale
    fi
  fi
  if [ -e "$failure" ]; then state=failed; fi
  if [ "$mode" = --alerts ]; then
    # A previous success remains valid during the retry window. A first
    # attempt or failed retry is pending until the relevant deadline.
    if [ "$state" != healthy ]; then
      if [ "$2" = drill ]; then
        if [ "$(date -u -d "@$slot" +%d)" = 01 ]; then state=pending; fi
      elif [ "$slot" != "$previous" ]; then state=pending
      fi
    fi
    if [ "$state" = 'never run' ]; then state=missing; fi
    printf '%s %s\n' "$2" "$state"
    return
  fi
  printf '%-16s %-10s last success %s\n' "$label" "$state" "$last"
  if [ "$state" != healthy ]; then overall=unhealthy; fi
}

if [ "$mode" != --alerts ]; then echo 'Scheduler        running'; fi
report Snapshot snapshot "$slot" "$previous"
report Prune backup "$slot" "$previous"
report 'Restore drill' drill "$(date -u -d "@$slot" +%Y-%m)" "$(date -u -d "@$previous" +%Y-%m)"
if [ "$mode" = --alerts ]; then exit 0; fi
printf 'Next backup      %s\n' "$(date -u -d "@$((slot + 86400))" '+%Y-%m-%d %H:%M UTC')"
printf 'Overall          %s\n' "$overall"
[ "$overall" = healthy ] || exit 3
