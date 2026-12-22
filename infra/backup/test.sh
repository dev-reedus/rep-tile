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

backup-job init
# Gaps between snapshots must not extend the retention window.
for age in 31 29; do
  stamp=$(date -d "@$(($(date +%s) - age * 86400))" '+%Y-%m-%d %H:%M:%S')
  restic backup --time "$stamp" --tag "age-$age" --host reptile-postgres \
    --stdin-filename reptile.dump --stdin-from-command -- pg_dump -w -Fc --no-acl
done
backup-job backup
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
