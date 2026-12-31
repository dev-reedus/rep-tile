#!/usr/bin/env bash
# Test only disposable, uniquely named projects. No external storage or mail.
set -euo pipefail
cd "$(dirname "$0")"
project="reptile-roles-$(python3 -c 'import uuid; print(uuid.uuid4().hex)')"
export COMPOSE_PROJECT_NAME=$project
export REPTILE_WEB_ENABLED=false REPTILE_API_ENABLED=true REPTILE_API_PORT=0 REPTILE_PROXY_NETWORK=''
export REPTILE_DB_PASSWORD=abcdef MAIL_FROM=test@example.test RESEND_API_KEY=test-only
export REPTILE_TRUSTED_PROXIES='' REPTILE_CLIENT_IP_HEADER='' MAIL_PROVIDER=resend
export REPTILE_IMAGE_PREFIX=${1:?Specify local image prefix}
tag=${2:?Specify local image tag}
previous_tag=${3:-$tag}
password=$(printf 'a%.0s' {1..64})
export REPTILE_RUNTIME_PASSWORD=$password
stack() {
  REPTILE_IMAGE_TAG=$tag docker compose --env-file .env.example -f compose.api.yml -f compose.image.server.yml "$@"
}
# Model the previous deployment's owner connection only on a restored fixture.
legacy() {
  tag=$previous_tag stack -f - up --no-build --no-deps -d --wait --wait-timeout 60 server <<'YAML'
services:
  server:
    command: ["node", "src/main.ts", "--operations"]
    environment:
      DATABASE_URL: postgres://reptile:abcdef@reptile-postgres:5432/reptile
YAML
}
cleanup() {
  COMPOSE_PROJECT_NAME=$project stack down -v
  COMPOSE_PROJECT_NAME=$project-restore stack down -v
}
trap cleanup EXIT
sql() { stack exec -T postgres psql -X -v ON_ERROR_STOP=1 -qAt -U "${1:-reptile}" -d reptile; }
up() { stack up --no-build -d --wait --wait-timeout 60 "$@"; }
check_runtime() {
  up server
  stack exec -T server node src/status.ts | grep -q 'API readiness    ready'
  stack exec -T server node --input-type=module <<'JS'
import {Pool} from 'pg';
import assert from 'node:assert/strict';
const pool = new Pool({connectionString: process.env.DATABASE_URL});
try {
  assert.equal((await pool.query("SELECT current_user")).rows[0].current_user, "reptile_runtime");
  for (const sql of [
    "CREATE TABLE public.forbidden (id integer)",
    "ALTER TABLE users ADD COLUMN forbidden integer",
    "UPDATE schema_migrations SET checksum='bad' WHERE false",
    "TRUNCATE sync_rows"
  ]) await assert.rejects(pool.query(sql), {code:"42501"});
} finally { await pool.end(); }
JS
}
up postgres
# Invalid configuration and failed provisioning must leave no new role.
for bad in invalid "$REPTILE_DB_PASSWORD"; do
  if REPTILE_RUNTIME_PASSWORD=$bad stack run --rm --no-deps -T migrate; then exit 1; fi
done
sql <<< 'GRANT CREATE ON SCHEMA public TO PUBLIC;'
if stack run --rm --no-deps -T migrate; then exit 1; fi
[[ $(sql <<< "SELECT to_regclass('schema_migrations') IS NULL") == t ]]
[[ $(sql <<< "SELECT count(*) FROM pg_roles WHERE rolname='reptile_runtime'") == 0 ]]
sql <<< 'REVOKE CREATE ON SCHEMA public FROM PUBLIC;'
check_runtime
# The migration job must validate the existing login without resetting its password.
if REPTILE_RUNTIME_PASSWORD=$(printf 'b%.0s' {1..64}) stack run --rm --no-deps -T migrate; then exit 1; fi
sql <<< 'GRANT SELECT (snapshot) ON sync_rows TO reptile_monitor;'
if stack run --rm --no-deps -T migrate; then exit 1; fi
sql <<< 'REVOKE SELECT (snapshot) ON sync_rows FROM reptile_monitor;'
sql <<< 'GRANT CREATE ON SCHEMA public TO reptile_runtime;'
if stack run --rm --no-deps -T migrate; then exit 1; fi
sql <<< 'REVOKE CREATE ON SCHEMA public FROM reptile_runtime;'
check_runtime
stack exec -T server node --input-type=module <<'JS'
import assert from 'node:assert/strict';
import {Pool} from 'pg';
import {issueCode, complete, login, redeem, account} from './src/authStore.ts';
import {push, pull} from './src/syncStore.ts';
const pool = new Pool({connectionString: process.env.DATABASE_URL});
try {
  const email = 'private-marker@example.test';
  const password = 'test-password';
  const code = await issueCode(pool, {email, purpose:'verify', language:'en'});
  assert.ok(await complete(pool, {...code,password}));
  const session = await login(pool,email,password);
  const updated = await redeem(pool,session.refreshToken,false);
  const user = await account(pool,updated.accessToken);
  const now = new Date().toISOString();
  const change = {table:'workouts',mutation:'test',row:{id:crypto.randomUUID(),updated_at:now,notes:'private-marker'}};
  const result = await push(pool,user.id,{changes:[change],since:0,now});
  assert.deepEqual(result.accepted,['test']);
  assert.equal((await pull(pool,user.id,0)).changes.length,1);
} finally { await pool.end(); }
JS

logs=$(stack logs --no-log-prefix postgres migrate server)
[[ $logs != *"$password"* ]]
report=$(REPTILE_IMAGE_TAG='' ./admin.sh grants)
[[ $report == *reptile_runtime* && $report != *private-marker* ]]
# Verify stopped migration jobs and normal container rotation, using only fixture settings.
docker=(docker)
env_file=.env.example
export REPTILE_IMAGE_TAG=''
. ./compose.sh
. ./check-logs.sh
check_log_rotation

COMPOSE_PROJECT_NAME=$project-restore up postgres
stack exec -T postgres pg_dump -U reptile -Fc --no-acl reptile |
  COMPOSE_PROJECT_NAME=$project-restore stack exec -T postgres pg_restore -U reptile -d reptile --exit-on-error --no-acl --no-owner
export COMPOSE_PROJECT_NAME=$project-restore
# Legacy owner mode on the restored copy, then split credentials and roll back.
legacy
check_runtime
[[ $(sql reptile_runtime <<< 'SELECT count(*) FROM sync_rows') == 1 ]]
legacy
[[ $(sql <<< 'SELECT count(*) FROM sync_rows') == 1 ]]
echo 'Database role checks passed.'
