import { NewerSchemaError } from "./errors.ts";
import type { SqlDriver } from "./driver.ts";
import { SCHEMA_V1 } from "./schema-v1.ts";
import { SCHEMA_V2 } from "./schema-v2.ts";
import { SCHEMA_V5 } from "./schema-v5.ts";
import { SCHEMA_V4 } from "./schema-v4.ts";
import { SCHEMA_V3 } from "./schema-v3.ts";

export type Migration = { version: number; statements: readonly string[] };

/** Append-only. Never edit a migration that has shipped. */
export const MIGRATIONS: readonly Migration[] = [
  { version: 1, statements: SCHEMA_V1 },
  { version: 2, statements: SCHEMA_V2 },
  { version: 3, statements: SCHEMA_V3 },
  { version: 4, statements: SCHEMA_V4 },
  { version: 5, statements: SCHEMA_V5 },
  {
    version: 6,
    statements: [
      "ALTER TABLE sets ADD COLUMN duration_sec INTEGER",
      "ALTER TABLE sets ADD COLUMN distance_m INTEGER",
    ],
  },
  {
    version: 7,
    statements: [
      // New devices are inserted after migration. Upgrades skip onboarding.
      "ALTER TABLE device ADD COLUMN welcome_complete INTEGER NOT NULL DEFAULT 0",
      "UPDATE device SET welcome_complete = 1",
    ],
  },
  {
    version: 8,
    statements: [
      "ALTER TABLE sync_state ADD COLUMN owner TEXT",
      "ALTER TABLE sync_state ADD COLUMN rescanning INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE sync_state ADD COLUMN enabled INTEGER NOT NULL DEFAULT 1",
      "ALTER TABLE sync_outbox ADD COLUMN mutation TEXT",
      "UPDATE sync_outbox SET mutation=lower(hex(randomblob(16)))",
    ],
  },
  {
    version: 9,
    statements: [
      "ALTER TABLE routine_exercises ADD COLUMN progression_step REAL CHECK (progression_step > 0)",
    ],
  },
];

async function currentVersion(db: SqlDriver): Promise<number> {
  const rows = await db.all<{ user_version: number }>("PRAGMA user_version");
  return rows[0]?.user_version ?? 0;
}

/**
 * Applies pending migrations, each in its own transaction, so a failure
 * leaves the database at the last good version. Returns the version.
 */
export async function migrate(
  db: SqlDriver,
  migrations: readonly Migration[] = MIGRATIONS,
): Promise<number> {
  migrations.forEach((m, i) => {
    if (m.version !== i + 1) {
      throw new Error(
        `Migration versions must be 1..n without gaps; got ${String(m.version)} at index ${String(i)}`,
      );
    }
  });

  let version = await currentVersion(db);
  if (version > migrations.length) {
    // e.g. a stale cached web bundle opening a database a newer app upgraded.
    throw new NewerSchemaError(
      `Database schema v${String(version)} is newer than this app (v${String(migrations.length)})`,
    );
  }
  for (const m of migrations) {
    if (m.version <= version) continue;
    version = await db.transaction(async (tx) => {
      // Re-check inside the transaction: a concurrent migrate may have run it.
      const current = await currentVersion(tx);
      if (current >= m.version) return current;
      for (const sql of m.statements) await tx.run(sql);
      // Integer from our own list, not user input.
      await tx.run(`PRAGMA user_version = ${String(m.version)}`);
      return m.version;
    });
  }
  return version;
}
