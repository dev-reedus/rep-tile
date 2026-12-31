#!/usr/bin/env bash
# Exercise the Pi setup and scheduler without Docker, storage or email.
set -euo pipefail
cd "$(dirname "$0")"
source=$PWD
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export PATH="$work/bin:$PATH" LOG="$work/events"
mkdir -p "$work"/{bin,backup,server}
cp run.sh setup-r2.sh config.sh .env.example "$work/backup"
cat > "$work/bin/docker" <<'STUB'
#!/usr/bin/env bash
case "$*" in
  'ps -q '*) echo "${SCHEDULER:-}"; exit 0 ;;
  'exec scheduler backup-job status') echo 'Scheduler running'; exit "${STATUS:-0}" ;;
  info|'build '*|'compose version') exit 0 ;;
  *'config --environment')
    printf 'REPTILE_WEB_ENABLED=false\nREPTILE_API_ENABLED=true\nREPTILE_DB_PASSWORD=abcdef\nREPTILE_RUNTIME_PASSWORD=%064d\n'
    exit 0
    ;;
  *'config --services') printf 'server\npostgres\n'; exit 0 ;;
  *' ps -q '*) echo test-id; exit 0 ;;
  'container inspect '*) echo 'running local 10m 3'; exit 0 ;;
  'run '*) [[ "$*" == *'--log-driver none '* ]] || exit 1; action=${!#} ;;
  *' config') echo 'name: reptile'; exit 0 ;;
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
printf '%s\n' "$endpoint" '' access exampleSecret |
  script --quiet --return --echo never --command ./setup-r2.sh /dev/null > "$work/output"
if grep -q exampleSecret "$work/output"; then exit 1; fi
[[ $(stat -c %a .env) == 600 ]]
grep -Fxq "RESTIC_REPOSITORY=s3:$endpoint/reptile-backups/postgres" .env
if ./setup-r2.sh; then exit 1; fi
[[ ! -s $LOG ]]
./run.sh backup
grep -qx backup "$LOG"

# The switch pauses backups with valid credentials. Recovery commands still work.
mkdir -p "$work/infra/server"
cp "$source"/../{run,compose,check-logs,admin}.sh "$work/infra"
ln -s ../backup "$work/infra/backup"
: > "$work/infra/.env"
"$work/infra/run.sh"
grep -qx ensure "$LOG"
echo 'BACKUP_ENABLED=false' >> .env
: > "$LOG"
./run.sh backup
[[ ! -s $LOG ]]
"$work/infra/run.sh"
if grep -qx ensure "$LOG"; then exit 1; fi
./run.sh snapshots
grep -qx snapshots "$LOG"
./run.sh dump latest > "$work/archive"
./run.sh verify
sed -i 's/^BACKUP_ENABLED=.*/BACKUP_ENABLED=true/' .env
: > "$LOG"
./run.sh backup
grep -qx backup "$LOG"
sed -i 's/^BACKUP_ENABLED=.*/BACKUP_ENABLED=nope/' .env
if ./run.sh backup; then exit 1; fi
admin="$work/infra/admin.sh"
"$admin" --standalone backup-status | grep -q disabled
sed -i 's/^BACKUP_ENABLED=.*/BACKUP_ENABLED=false/' .env
"$admin" backup-status | grep -q disabled
if SCHEDULER=scheduler "$admin" backup-status; then exit 1; fi
sed -i 's/^BACKUP_ENABLED=.*/BACKUP_ENABLED=true/' .env
if "$admin" backup-status; then exit 1; fi
SCHEDULER=scheduler "$admin" backup-status | grep -qx 'Scheduler running'
if SCHEDULER=scheduler STATUS=3 "$admin" backup-status; then exit 1; fi
if "$admin" backup-status unexpected; then exit 1; fi
echo 'Backup setup checks passed.'
