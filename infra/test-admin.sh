#!/usr/bin/env bash
# Use a unique Compose project and synthetic accounts only.
set -euo pipefail
cd "$(dirname "$0")"
export COMPOSE_PROJECT_NAME="reptile-admin-test-$(python3 -c 'import uuid; print(uuid.uuid4().hex)')"
export REPTILE_RUNTIME_PASSWORD=$(printf 'a%.0s' {1..64}) REPTILE_DB_PASSWORD=abcdef REPTILE_API_ENABLED=true REPTILE_WEB_ENABLED=false
export MAIL_FROM=test@example.test REPTILE_PROXY_NETWORK='' REPTILE_IMAGE_TAG=''
compose=(docker compose --env-file .env.example -f compose.api.yml)
cleanup() { "${compose[@]}" down -v; }
trap cleanup EXIT
"${compose[@]}" up -d --wait --no-deps postgres
sql() {
  "${compose[@]}" exec -T postgres psql -X -qAt -v ON_ERROR_STOP=1 -U reptile -d reptile
}
for migration in ../apps/server/src/*.sql; do sql < "$migration"; done
sql <<'SQL'
INSERT INTO users (email, password_hash) VALUES
 ('first@example.test', 'private-hash'), ('second@example.test', 'private-hash');
INSERT INTO auth_sessions (user_id,access_hash,access_expires_at)
 SELECT id,'private-token',now()+interval '10 minutes' FROM users WHERE email='first@example.test';
INSERT INTO sync_rows (user_id,table_name,row_id,server_seq,ordered_at,mutation,snapshot)
 SELECT id,'workouts',gen_random_uuid(),1,123,'test','{"note":"private-note"}'
 FROM users WHERE email='first@example.test';
SQL
[[ $(./admin.sh stats) == *'accounts '* ]]
[[ $(./admin.sh users) == *second@example.test* ]]
[[ $(./admin.sh users 2) != *@example.test* ]]
details=$(./admin.sh user FIRST@example.test)
[[ $details == *first@example.test* && $details != *private-* ]]
if ./admin.sh user "o'hara@example.test"; then exit 1; fi
if ./admin.sh users 0; then exit 1; fi
if ./admin.sh delete-user first@example.test <<<"DELETE first@example.test"; then exit 1; fi
python3 - <<'PY'
import os, subprocess
def confirm(answer, success):
    master, slave = os.openpty()
    try:
        os.write(master, (answer + "\n").encode())
        result = subprocess.run(["./admin.sh", "delete-user", "first@example.test"],
                                stdin=slave, timeout=30)
        assert (result.returncode == 0) == success
    finally:
        os.close(slave)
        os.close(master)
confirm("DELETE second@example.test", False)
confirm("DELETE first@example.test", True)
PY
[[ $(sql <<<'SELECT email FROM users') == second@example.test ]]
[[ $(sql <<<'SELECT count(*) FROM auth_sessions') == 0 ]]
[[ $(sql <<<'SELECT count(*) FROM sync_rows') == 0 ]]
echo 'Admin checks passed.'
