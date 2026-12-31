#!/usr/bin/env bash
# Local operator tool. Uses the running Compose services, never a public endpoint.
set -euo pipefail
cd "$(dirname "$0")"

usage() {
  cat <<'HELP'
Usage: infra/admin.sh [--standalone] COMMAND
  alerts                Show local alert configuration and incidents
  status                Show private API readiness and process metrics
  backup-status         Show scheduled snapshot, prune and restore health
  db-status             Show PostgreSQL, storage and maintenance health
  grants                Show database role and table privileges
  stats                 Show account, session and sync totals
  users [PAGE]          List accounts, 50 per page starting at 1
  user [EMAIL]          Show account metadata without diary contents
  delete-user [EMAIL]   Permanently delete one account after confirmation

Omit EMAIL to keep it out of shell history. Verify ownership before deletion.
Use --standalone only for the separate infra/server development stack.
HELP
}
fail() { echo "$1" >&2; exit 1; }

infra_dir=$PWD
standalone=false
if [[ ${1:-} == --standalone ]]; then standalone=true; shift; fi
command=${1:-help}
case "$command" in
  help|-h|--help) usage; exit 0 ;;
  alerts)
    [[ $# == 1 && $standalone == false ]] || fail 'Use admin.sh alerts on the self-hosted API.'
    exec ./alerts/run.sh --status
    ;;
  backup-status)
    [[ $# == 1 || ( $# == 2 && $2 == --alerts ) ]] || fail 'backup-status takes no arguments.'
    ;;
  alert-probe|db-status|grants|stats|status) [[ $# == 1 ]] || fail "$command takes no arguments." ;;
  users)
    page=${2-1}
    [[ $# -le 2 && $page =~ ^[1-9][0-9]{0,7}$ ]] || fail 'Enter a positive page number (up to 8 digits).'
    ;;
  user|delete-user)
    [[ $# -le 2 ]] || fail 'Specify one email address.'
    if [[ $command == delete-user && ! -t 0 ]]; then
      fail 'Deletion requires an interactive terminal.'
    fi
    if [[ $# == 2 ]]; then
      email=$2
    else
      [[ -t 0 ]] || fail 'Specify an email address or use a terminal.'
      read -r -p 'Account email: ' email
    fi
    [[ ${#email} -le 254 && $email == ?*@?* && ! $email =~ [[:space:][:cntrl:]] ]] || fail 'Invalid email address.'
    ;;
  *) usage >&2; exit 2 ;;
esac

if $standalone; then
  cd server
  compose=(docker compose -f compose.yml)
  target='standalone API'
else
  docker=(docker)
  env_file=.env
  [[ -f $env_file ]] || env_file=.env.example
  # shellcheck source=compose.sh
  . ./compose.sh
  [[ $api_enabled == true ]] || fail 'API disabled. For infra/server use --standalone.'
  target='self-hosted API'
fi
# SQL comes from quoted heredocs. psql quotes all variables as SQL literals.
db() {
  "${compose[@]}" exec -T postgres psql -X -q -P pager=off -v ON_ERROR_STOP=1 -U reptile -d reptile "$@"
}
case "$command" in
  alert-probe)
    # Independent readings. An unavailable service must not hide the others.
    if db -Atc 'SELECT 1' >/dev/null 2>&1; then echo 'db 1'; else echo 'db 0'; fi
    "${compose[@]}" exec -T postgres sh -c 'df -Pk "$PGDATA"' 2>/dev/null |
      awk 'NR == 2 && $4 ~ /^[0-9]+$/ && $2 > 0 { print "disk", 100 * $4 / $2 }' || true
    "${compose[@]}" exec -T server node src/status.ts --alerts 2>/dev/null || true
    ;;
  backup-status)
    if $standalone; then
      echo 'Scheduled backups disabled (standalone supports manual backups only).'
      exit 0
    fi
    # shellcheck source=backup/config.sh
    . ./backup/config.sh
    project=$("${compose[@]}" config | sed -n 's/^name: //p')
    [[ -n $project ]] || fail 'Missing Compose project name.'
    scheduler=$(docker ps -q --filter "label=com.docker.compose.project=$project" \
      --filter label=com.docker.compose.service=backup --filter label=com.docker.compose.oneoff=False)
    if [[ $backup_fields == 0 || $backup_enabled == false ]]; then
      [[ -z $scheduler ]] || fail 'Backups disabled in configuration but scheduler still running. Redeploy to apply.'
      if [[ ${2:-} == --alerts ]]; then echo disabled; exit 0; fi
      echo 'Scheduled backups disabled (snapshot, prune and restore drill).'
      exit 0
    fi
    [[ -n $scheduler && $scheduler != *$'\n'* ]] || fail 'Backup scheduler unavailable. Check the deployment.'
    shift
    if docker exec "$scheduler" backup-job status "$@" 2>/dev/null; then exit 0; else result=$?; fi
    if [[ $result == 3 ]]; then exit 1; fi
    fail 'Backup status unavailable. Check the scheduler image and state volume.'
    ;;
  db-status)
    # shellcheck source=database-status.sh
    . "$infra_dir/database-status.sh"
    database_status
    ;;
  grants)
    db < "$infra_dir/database-grants.sql"
    ;;
  status)
    "${compose[@]}" exec -T server node src/status.ts
    ;;
  stats)
    db -x <<'SQL'
SELECT count(*) AS accounts,
       count(*) FILTER (WHERE email_verified_at IS NOT NULL) AS verified_accounts,
       count(*) FILTER (WHERE sync_cursor > 0) AS accounts_with_sync_history,
       (SELECT count(*) FROM auth_sessions WHERE expires_at > now()) AS unexpired_sessions,
       (SELECT count(*) FROM sync_rows) AS sync_rows
FROM users;
SQL
    ;;
  users)
    db -v offset="$(((page-1)*50))" <<'SQL'
SELECT email, created_at, email_verified_at, id FROM users
ORDER BY created_at DESC, id LIMIT 50 OFFSET :'offset'::bigint;
SQL
    ;;
  user|delete-user)
    id=$(db -At -v email="$email" <<'SQL'
SELECT id FROM users WHERE lower(email) = lower(:'email');
SQL
    )
    [[ -n $id ]] || fail 'Account not found.'
    [[ $id =~ ^[0-9a-f-]{36}$ ]] || fail 'Unexpected account lookup result.'
    db -x -v id="$id" <<'SQL'
SELECT id, email, created_at, email_verified_at,
       (SELECT count(*) FROM auth_sessions WHERE user_id = u.id AND expires_at > now()) AS unexpired_sessions,
       (SELECT count(*) FROM sync_rows WHERE user_id = u.id) AS sync_rows,
       (SELECT max(received_at) FROM sync_rows WHERE user_id = u.id) AS last_sync_write
FROM users u WHERE id = :'id'::uuid;
SQL
    [[ $command == delete-user ]] || exit 0
    printf 'Target: %s (%s)\n' "$target" "${COMPOSE_PROJECT_NAME:-default project}" >&2
    echo 'Confirm only after verifying ownership. This permanently deletes the account, sessions and synced diary.' >&2
    read -r -p "Type DELETE $email to confirm: " answer || fail 'Cancelled.'
    [[ $answer == "DELETE $email" ]] || fail 'Cancelled.'
    # One atomic statement, including cascades. Never follow a recycled address.
    deleted=$(db -At -v id="$id" -v email="$email" <<'SQL'
DELETE FROM users WHERE id = :'id'::uuid AND lower(email) = lower(:'email') RETURNING id;
SQL
    )
    [[ $deleted == "$id" ]] || fail 'Account changed or disappeared. Nothing deleted.'
    echo 'Account deleted. Local diaries, exports and previous backups remain.'
    ;;
esac
