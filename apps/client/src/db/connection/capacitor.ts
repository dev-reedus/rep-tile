import { PersistenceError } from "../errors.ts";
import type { RawConnection, Row, SqlValue } from "../driver.ts";

/** The slice of the plugin's SQLiteDBConnection this module uses. */
export type PluginDb = {
  run(sql: string, values: SqlValue[], transaction: boolean): Promise<unknown>;
  query(sql: string, values: SqlValue[]): Promise<{ values?: Row[] }>;
};

function firstWord(sql: string): string {
  return (sql.trim().split(/\s+/)[0] ?? "").toUpperCase();
}

/**
 * RawConnection over @capacitor-community/sqlite. The plugin's own per-call
 * transaction is always off: createDriver issues BEGIN/COMMIT itself.
 *
 * `save` is given on the web only (jeep-sqlite keeps the DB in memory):
 * a write resolves only once it's in the store, i.e. after a top-level
 * COMMIT or after any statement run outside a transaction.
 */
export function capacitorConnection(
  db: PluginDb,
  opts: { save?: () => Promise<void> },
): RawConnection {
  let inTransaction = false;
  let dirty = false;
  let failure: PersistenceError | undefined;
  return {
    async run(sql, params) {
      if (failure) throw failure;
      const word = firstWord(sql);
      if (word === "ROLLBACK") {
        // Even when ROLLBACK fails (SQLite may already have rolled back on
        // its own), the transaction is over: later writes must save.
        try {
          await db.run(sql, [...params], false);
        } finally {
          inTransaction = false;
        }
        return;
      }
      await db.run(sql, [...params], false);
      if (word === "BEGIN") {
        inTransaction = true;
        dirty = false;
        return;
      }
      if (word === "COMMIT" || word === "END") {
        inTransaction = false;
        if (!dirty) return; // A read-only export needs no IndexedDB write.
      }
      if (inTransaction) {
        dirty = true;
        return;
      }
      if (!opts.save) return;
      try {
        await opts.save();
      } catch (cause) {
        // COMMIT has already happened. Even a queued write would persist
        // the failed change, so retire this connection until page reload.
        failure = new PersistenceError("Web database save failed", { cause });
        throw failure;
      }
    },
    async all(sql, params) {
      if (failure) throw failure;
      const result = await db.query(sql, [...params]);
      return result.values ?? [];
    },
  };
}
