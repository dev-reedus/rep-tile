#!/usr/bin/env bash
# Exercise the Pi setup and scheduler without Docker, storage or email.
set -euo pipefail
cd "$(dirname "$0")"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export PATH="$work/bin:$PATH" LOG="$work/events"
mkdir -p "$work"/{bin,backup,server}
cp run.sh setup-r2.sh config.sh .env.example "$work/backup"
cat > "$work/bin/docker" <<'STUB'
#!/usr/bin/env bash
case "$*" in
  'build '*|'compose version') exit 0 ;;
  *'backup backup') action=backup ;;
  *) action=${!#} ;;
esac
echo "$action" >> "$LOG"
[[ $action != "${FAIL:-}" ]]
STUB
chmod +x "$work"/bin/*
cd "$work/backup"
# Neither an absent file nor an untouched template should invoke Docker or curl.
./run.sh backup
: > .env
./run.sh backup
cp .env.example .env
./run.sh backup
if ./run.sh verify; then exit 1; fi
if ./run.sh dump latest > "$work/archive"; then exit 1; fi
sed -i 's/^AWS_ACCESS_KEY_ID=$/AWS_ACCESS_KEY_ID=partial/' .env
if ./run.sh backup; then exit 1; fi
[[ ! -s $LOG ]]
mv .env "$work/partial"
endpoint=https://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.eu.r2.cloudflarestorage.com
printf '%s\n' "$endpoint" '' access exampleSecret INIT |
  script --quiet --return --echo never --command ./setup-r2.sh /dev/null > "$work/output"
if grep -q exampleSecret "$work/output"; then exit 1; fi
[[ $(stat -c %a .env) == 600 ]]
grep -Fxq "RESTIC_REPOSITORY=s3:$endpoint/reptile-backups/postgres" .env
if ./setup-r2.sh; then exit 1; fi
grep -qx init "$LOG"
./run.sh backup
grep -qx backup "$LOG"
echo 'Backup setup checks passed.'
