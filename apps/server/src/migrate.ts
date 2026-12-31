import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { Client, type Pool, type PoolClient } from "pg";

// Append only. Keep the SQL alongside this module in the runtime image.
const migrations = [
  "001-users.sql",
  "002-auth.sql",
  "003-sync.sql",
  "004-registration.sql",
  "005-progression.sql",
  "006-passkeys.sql",
].map((name, index) => {
  const sql = readFileSync(new URL(name, import.meta.url), "utf8").replaceAll(
    "\r\n",
    "\n",
  );
  return {
    version: index + 1,
    sql,
    checksum: createHash("sha256").update(sql).digest("hex"),
  };
});

function mismatch(version: number) {
  return Object.assign(
    new Error("Incompatible database migration " + String(version)),
    { code: "MIGRATION_MISMATCH" },
  );
}

async function checkHistory(db: Pool | PoolClient) {
  const { rows } = await db.query<{ version: number; checksum: string }>(
    "SELECT version, checksum FROM schema_migrations ORDER BY version",
  );
  for (const [index, row] of rows.entries()) {
    if (
      row.version !== index + 1 ||
      row.checksum !== migrations[index]?.checksum
    )
      throw mismatch(row.version);
  }
  return rows.length;
}

// The restricted API must never apply a pending migration or create the ledger.
export async function verifyMigrations(pool: Pool) {
  const count = await checkHistory(pool);
  if (count !== migrations.length) throw mismatch(count + 1);
}

// Fail closed on existing privileged logins or older clusters where PUBLIC
// still has CREATE. Do not silently change other roles or shared schema ACLs.
async function checkRuntime(db: Pool | PoolClient, login: boolean) {
  const result = await db.query(
    `
    SELECT 1 FROM pg_roles r
    WHERE rolname = 'reptile_runtime' AND rolcanlogin
      AND NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls)
      AND NOT EXISTS (SELECT FROM pg_auth_members WHERE member = r.oid)
      AND NOT has_database_privilege(r.oid, current_database(), 'CREATE')
      AND NOT has_schema_privilege(r.oid, 'public', 'CREATE')
      AND NOT EXISTS (SELECT FROM pg_class WHERE relnamespace = 'public'::regnamespace
                      AND relowner = r.oid)
      AND NOT has_any_column_privilege(r.oid, 'public.schema_migrations', 'INSERT,UPDATE')
      AND NOT has_table_privilege(r.oid, 'public.schema_migrations', 'DELETE,TRUNCATE')
      AND (NOT $1::boolean OR (current_user = r.rolname AND current_schema() = 'public'))
  `,
    [login],
  );
  if (result.rowCount !== 1) {
    throw Object.assign(new Error("Unsafe or missing runtime role"), {
      code: "UNSAFE_RUNTIME",
    });
  }
}

export async function verifyRuntime(pool: Pool) {
  await checkRuntime(pool, true);
  await verifyMigrations(pool);
}

// Called under the migration lock. Existing credentials must authenticate
// before we apply changes. A deployment never rotates a password.
async function ensureRuntime(client: PoolClient, runtime: URL) {
  const role = await client.query(
    "SELECT FROM pg_roles WHERE rolname = 'reptile_runtime'",
  );
  if (role.rowCount) {
    const probe = new Client({
      connectionString: runtime.href,
      connectionTimeoutMillis: 3000,
    });
    try {
      await probe.connect();
    } finally {
      await probe.end();
    }
    return;
  }

  // CREATE ROLE cannot take a bind parameter. Keep the password out of the
  // SQL text and limit the setting and parameter logging changes to this transaction.
  await client.query(`
    SET LOCAL log_parameter_max_length = 0;
    SET LOCAL log_parameter_max_length_on_error = 0;
    SET LOCAL password_encryption = 'scram-sha-256';
  `);
  await client.query(
    "SELECT set_config('reptile.runtime_password', $1, true)",
    [runtime.password],
  );
  await client.query(`
    DO $create$
    BEGIN
      EXECUTE format('CREATE ROLE reptile_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD %L',
                     current_setting('reptile.runtime_password'));
    END
    $create$;
  `);
}

// SSH switches to this non-login role for catalog queries. Never grant
// pg_monitor or pg_read_all_stats, which expose other sessions' SQL text.
async function ensureMonitor(client: PoolClient) {
  await client.query(`
    DO $monitor$
    BEGIN
      IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'reptile_monitor') THEN
        CREATE ROLE reptile_monitor NOLOGIN;
      END IF;
    END
    $monitor$;
  `);
  const result = await client.query(`
    SELECT 1 FROM pg_roles r
    WHERE rolname = 'reptile_monitor' AND NOT rolcanlogin
      AND NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls)
      AND NOT EXISTS (SELECT FROM pg_auth_members WHERE member = r.oid OR roleid = r.oid)
      AND NOT has_database_privilege(r.oid, current_database(), 'CREATE')
      AND NOT has_schema_privilege(r.oid, 'public', 'CREATE')
      AND NOT EXISTS (
        SELECT FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace
        AND c.relkind IN ('r','p','v','m','f') AND (
          c.relowner = r.oid OR has_table_privilege(r.oid,c.oid,'DELETE,TRUNCATE,TRIGGER')
          OR has_any_column_privilege(r.oid,c.oid,'INSERT,UPDATE,REFERENCES')
          OR (c.relname <> 'schema_migrations' AND has_any_column_privilege(r.oid,c.oid,'SELECT'))
        )
      )
  `);
  if (result.rowCount !== 1) {
    throw Object.assign(new Error("Unsafe monitoring role"), {
      code: "UNSAFE_MONITOR",
    });
  }
  await client.query(`
    GRANT USAGE ON SCHEMA public TO reptile_monitor;
    GRANT SELECT ON public.schema_migrations TO reptile_monitor;
  `);
}

export async function migrate(pool: Pool, runtime?: URL) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Hold the lock through commit, including creation of the tracking table.
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext('reptile:migrations'))",
    );
    if (runtime) await ensureRuntime(client, runtime);
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
 version integer PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now()
 )`);
    const applied = await checkHistory(client);
    for (const migration of migrations.slice(applied)) {
      await client.query(migration.sql);
      await client.query(
        "INSERT INTO schema_migrations(version, checksum) VALUES ($1,$2)",
        [migration.version, migration.checksum],
      );
    }
    if (runtime) {
      await checkRuntime(client, false);
      await ensureMonitor(client);
      await client.query(`
        GRANT USAGE ON SCHEMA public TO reptile_runtime;
        GRANT SELECT ON public.schema_migrations TO reptile_runtime;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.users, public.auth_codes,
          public.auth_sessions, public.passkeys TO reptile_runtime;
        GRANT SELECT, INSERT, UPDATE ON public.auth_refresh, public.sync_rows TO reptile_runtime;
        GRANT SELECT, INSERT, DELETE ON public.passkey_challenges TO reptile_runtime;
        GRANT INSERT ON public.sync_receipts TO reptile_runtime;
      `);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
