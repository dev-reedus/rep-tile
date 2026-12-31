#!/bin/sh
set -eu
umask 077

# A stable identity groups snapshots across disposable container hostnames.
repository() {
  command=$1
  shift
  restic "$command" --host reptile-postgres --path /reptile.dump "$@"
}

case "$1" in
  schedule) exec backup-schedule ;;
  status) exec backup-status "${2:-}" ;;
  listen)
    # By default socat hangs up 0.5 seconds after the dump ends, even if the
    # restore is still running. Match the scheduler's three-hour limit.
    exec socat -t 10800 UNIX-LISTEN:/drill/verify.sock,unlink-early,fork,max-children=1 EXEC:"backup-job verify"
    ;;
  ensure)
    # restic 0.17+ distinguishes a missing repository (10) from bad
    # credentials, unreachable storage and other errors. Fail closed otherwise.
    repo=$(printf '%s' "$RESTIC_REPOSITORY" | sha256sum | cut -d' ' -f1)
    if restic cat config >/dev/null 2>/tmp/repository-error; then
      echo 'Existing backup repository verified.'
    else
      status=$?
      if [ "$status" -ne 10 ]; then
        cat /tmp/repository-error >&2
        exit "$status"
      fi
      if [ -e "/schedule/$repo.ready" ] || [ -e "/schedule/$repo.backup" ]; then
        echo 'Previously used repository is missing. Check storage before redeploying.' >&2
        exit 1
      fi
      echo 'Initializing a new encrypted backup repository.'
      restic init
    fi
    touch "/schedule/$repo.ready"
    ;;
  init) exec restic init ;;
  check) exec restic check ;;
  snapshots) repository snapshots ;;
  backup|snapshot)
    # A failed pg_dump must never publish a partial snapshot or trigger pruning.
    restic backup --host reptile-postgres --stdin-filename reptile.dump \
      --stdin-from-command -- pg_dump -w -Fc --no-acl
    # Manual backups still perform both steps. The scheduler retries separately.
    if [ "$1" = backup ]; then repository forget --keep-within 30d --prune; fi
    ;;
  prune)
    # A previous attempt may already have removed the expired snapshots.
    repository forget --keep-within 30d
    restic prune
    ;;
  dump)
    case "$2" in
      latest) ;;
      ''|*[!0-9a-f]*) exit 2 ;;
    esac
    repository dump "$2" /reptile.dump
    ;;
  verify)
    # Only run in a disposable, offline container. Never inherit a DB target.
    work=$(mktemp -d)
    cleanup() {
      if [ -f "$work/data/postmaster.pid" ]; then
        pg_ctl -D "$work/data" -m immediate -w stop >/dev/null || return 1
      fi
      rm -rf "$work"
    }
    trap cleanup EXIT
    initdb -D "$work/data" --auth=trust --no-locale -E UTF8 >/dev/null
    pg_ctl -D "$work/data" -l "$work/log" -o "-h '' -k $work" -w start >/dev/null
    # Keep errors containing restored row values out of scheduler logs.
    if ! pg_restore -h "$work" -U postgres -d postgres --single-transaction \
      --no-owner --no-acl 2>"$work/restore.log"; then
      echo 'PostgreSQL restore failed' >&2
      exit 1
    fi
    result=$(psql -X -h "$work" -U postgres -d postgres -At -v ON_ERROR_STOP=1 <<'SQL'
SELECT (SELECT count(*) FROM schema_migrations WHERE version IN (1, 2, 3)) = 3
AND to_regclass('auth_codes') IS NOT NULL
AND to_regclass('auth_sessions') IS NOT NULL
AND to_regclass('auth_refresh') IS NOT NULL
AND to_regclass('sync_receipts') IS NOT NULL
AND NOT EXISTS (
  SELECT FROM sync_rows r JOIN users u ON u.id = r.user_id
  WHERE r.server_seq > u.sync_cursor
);
SQL
    )
    if [ "$result" != t ]; then
      echo 'Restored schema or sync cursor check failed' >&2
      exit 1
    fi
    echo 'Restore verified'
    ;;
  *) exit 2 ;;
esac
