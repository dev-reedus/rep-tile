import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Pool } from "pg";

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

export async function migrate(pool: Pool) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Hold the lock through commit, including creation of the tracking table.
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext('reptile:migrations'))",
    );
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
 version integer PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now()
 )`);
    const { rows } = await client.query<{ version: number; checksum: string }>(
      "SELECT version, checksum FROM schema_migrations ORDER BY version",
    );
    for (const [index, row] of rows.entries()) {
      if (
        row.version !== index + 1 ||
        row.checksum !== migrations[index]?.checksum
      )
        throw Object.assign(
          new Error("Incompatible database migration " + String(row.version)),
          { code: "MIGRATION_MISMATCH" },
        );
    }
    for (const migration of migrations.slice(rows.length)) {
      await client.query(migration.sql);
      await client.query(
        "INSERT INTO schema_migrations(version, checksum) VALUES ($1,$2)",
        [migration.version, migration.checksum],
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
