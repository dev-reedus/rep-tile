#!/bin/sh
# Runs only inside a disposable, network-disabled test container.
set -eu
set -o pipefail
export RESTIC_REPOSITORY=/tmp/repo RESTIC_PASSWORD=test-only
export PGHOST=/tmp PGDATABASE=postgres
initdb -D /tmp/source --auth=trust >/dev/null
pg_ctl -D /tmp/source -l /tmp/source.log -o "-h '' -k /tmp" -w start
trap 'pg_ctl -D /tmp/source -m immediate -w stop' EXIT
for migration in /migrations/*.sql; do
  psql -v ON_ERROR_STOP=1 -qf "$migration"
done
psql -v ON_ERROR_STOP=1 -q <<'SQL'
CREATE TABLE schema_migrations (version integer PRIMARY KEY);
INSERT INTO schema_migrations VALUES (1),(2),(3);
INSERT INTO users (email, password_hash, sync_cursor) VALUES ('test@example.org','fake',1);
INSERT INTO sync_rows (user_id, table_name, row_id, server_seq, ordered_at, mutation, snapshot)
SELECT id, 'workouts', gen_random_uuid(), 1, 123, 'test', '{}' FROM users;
SQL

backup-job ensure
original=$(restic cat config)
backup-job ensure
if RESTIC_PASSWORD=wrong backup-job ensure; then exit 1; fi
test "$original" = "$(restic cat config)"
mv /tmp/repo /tmp/hidden
if backup-job ensure; then exit 1; fi
test ! -e /tmp/repo/config
mv /tmp/hidden /tmp/repo
# Gaps between snapshots must not extend the retention window.
for age in 31 29; do
  stamp=$(date -d "@$(($(date +%s) - age * 86400))" '+%Y-%m-%d %H:%M:%S')
  restic backup --time "$stamp" --tag "age-$age" --host reptile-postgres \
    --stdin-filename reptile.dump --stdin-from-command -- pg_dump -w -Fc --no-acl
done
# The first run performs the drill over the same socket as the Compose helper.
# Keep the restore busy after the dump ends. The reply must still get through.
mkdir /tmp/slow-bin
cat > /tmp/slow-bin/pg_restore <<SH
#!/bin/sh
$(command -v pg_restore) "\$@" || exit 1
sleep 3
SH
chmod +x /tmp/slow-bin/pg_restore
env -i PATH="/tmp/slow-bin:$PATH" backup-job listen &
listener=$!
backup-job schedule &
scheduler=$!
for i in $(seq 1 90); do
  if test -s /schedule/*.done; then break; fi
  sleep 1
done
test -s /schedule/*.done
test -s /schedule/*.drill
backup-job status
kill "$scheduler" "$listener"
wait "$scheduler"
test "$(restic snapshots --tag age-31 --json)" = '[]'
test "$(restic snapshots --tag age-29 --json)" != '[]'
backup-job snapshots
backup-job dump latest | backup-job verify
before=$(restic snapshots --json)
if RESTIC_PASSWORD=wrong backup-job dump latest >/dev/null; then exit 1; fi
# Simulate a command that fails after sending some data.
mkdir /tmp/bin
printf '#!/bin/sh\necho partial\nexit 1\n' >/tmp/bin/pg_dump
chmod +x /tmp/bin/pg_dump
if PATH="/tmp/bin:$PATH" backup-job backup; then exit 1; fi
test "$before" = "$(restic snapshots --json)"

# Ensure the check examines the restored data and leaves the source alone.
psql -v ON_ERROR_STOP=1 -c 'UPDATE users SET sync_cursor = 0'
pg_dump -Fc >/tmp/bad.dump
if backup-job verify </tmp/bad.dump; then exit 1; fi
test "$(psql -Atc 'SELECT sync_cursor FROM users')" = 0

# Exercise retry timing without waiting overnight. Replace only the scheduler's
# external commands in this disposable container and stop at its final sleep.
mkdir /tmp/scheduler-bin
cd /tmp/scheduler-bin
cat > date <<'SH'
#!/bin/sh
if [ "$2" = +%s ]; then echo "${NOW:-1800000000}"; else /bin/date "$@"; fi
SH
cat > backup-job <<'SH'
#!/bin/sh
echo "$1" >> /tmp/events
case "$1" in
  dump) echo archive ;;
  snapshot) [ "${FAIL_BACKUP:-}" != yes ] ;;
  prune) [ "${FAIL_PRUNE:-}" != yes ] ;;
  check) [ "${FAIL_DRILL:-}" != yes ] ;;
esac
SH
cat > socat <<'SH'
#!/bin/sh
grep -qx archive
if [ ! -e /tmp/first-attempt ]; then touch /tmp/first-attempt; exit 1; fi
echo 'Restore verified'
SH
cat > sleep <<'SH'
#!/bin/sh
if [ "$1" = 900 ]; then echo retry >> /tmp/events; else exit 42; fi
SH
cat > curl <<'SH'
#!/bin/sh
grep -qx 'url = "https://example.test/monitor"' || exit 1
echo ping >> /tmp/events
echo 200
SH
chmod +x date backup-job socat sleep curl
export PATH="/tmp/scheduler-bin:$PATH" BACKUP_HEARTBEAT_URL=https://example.test/monitor
export RESTIC_REPOSITORY=test-retry
run_cycle() {
  result=0
  backup-schedule || result=$?
  test "$result" = 42
}
run_cycle
test "$(grep -cx snapshot /tmp/events)" = 1
test "$(grep -cx retry /tmp/events)" = 1
test "$(grep -cx dump /tmp/events)" = 2
test "$(grep -cx ping /tmp/events)" = 1
: > /tmp/events
run_cycle
test ! -s /tmp/events
export FAIL_BACKUP=yes RESTIC_REPOSITORY=test-failure
run_cycle
test "$(grep -cx snapshot /tmp/events)" = 4
test "$(grep -cx retry /tmp/events)" = 3
if grep -qx ping /tmp/events; then exit 1; fi
echo 'Scheduler retry and restart checks passed'

# Status must work without the repository, and keep each result independent.
unhealthy() {
  result=0
  report=$(backup-status) || result=$?
  test "$result" = 3
  echo "$report"
}
unhealthy
echo "$report" | grep -Eq '^Snapshot +failed'
unset FAIL_BACKUP
export RESTIC_REPOSITORY=test-health
unhealthy
test "$(echo "$report" | grep -c 'never run')" = 3
: > /tmp/events
FAIL_PRUNE=yes run_cycle
test "$(grep -cx snapshot /tmp/events)" = 1
test "$(grep -cx prune /tmp/events)" = 4
unhealthy
echo "$report" | grep -Eq '^Snapshot +healthy'
echo "$report" | grep -Eq '^Prune +failed'
echo "$report" | grep -Eq '^Restore drill +never run'
FAIL_DRILL=yes run_cycle
test "$(grep -cx snapshot /tmp/events)" = 1
unhealthy
echo "$report" | grep -Eq '^Prune +healthy'
echo "$report" | grep -Eq '^Restore drill +failed'
export NOW=1800086400
unhealthy
test "$(echo "$report" | grep -c stale)" = 2
FAIL_DRILL=yes run_cycle
unhealthy
echo "$report" | grep -Eq '^Snapshot +healthy'
echo "$report" | grep -Eq '^Restore drill +failed'
run_cycle
backup-status
# A deployment predating separate snapshot markers still reports success.
repo=$(printf '%s' "$RESTIC_REPOSITORY" | sha256sum | cut -d' ' -f1)
mv "/schedule/$repo.snapshot" /tmp/old-marker
backup-status
slot=$(( (NOW - 8100) / 86400 * 86400 + 8100 ))
NOW=$((slot + 86400 + 3599)) backup-status
NOW=$((slot + 86400 + 3600)) unhealthy
echo "$report" | grep -Eq '^Snapshot +stale'
NOW=$((slot + 40 * 86400)) unhealthy
echo "$report" | grep -Eq '^Restore drill +stale'
echo 'Backup health checks passed'

backup-status --alerts | grep -x 'snapshot healthy'
NOW=$((slot + 86400 + 3600)) backup-status --alerts | grep -x 'snapshot stale'
NOW=$(date -u -d '2027-02-01 03:15:00' +%s) backup-status --alerts | grep -x 'drill pending'
NOW=$(date -u -d '2027-02-02 02:15:00' +%s) backup-status --alerts | grep -x 'drill stale'
