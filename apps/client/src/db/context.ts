import { uuidv7 } from "@reptile/shared";
import type { SqlDriver } from "./driver.ts";

/** Everything a repository needs; clock and ids are injectable for tests. */
export type DbContext = {
  db: SqlDriver;
  /** ISO UTC timestamp. */
  now: () => string;
  newId: () => string;
  /** Called for a stored row that fails to decode; lists skip it. */
  onInvalidRow: (table: string, raw: unknown, error: unknown) => void;
};

export function createContext(
  db: SqlDriver,
  opts: Partial<Omit<DbContext, "db">> = {},
): DbContext {
  return {
    db,
    now: opts.now ?? (() => new Date().toISOString()),
    newId: opts.newId ?? uuidv7,
    onInvalidRow:
      opts.onInvalidRow ??
      ((table, _raw, error) => {
        // Developer diagnostics only; never shown to the user. Typed locally
        // so this layer needs no DOM or Node globals.
        (
          globalThis as { console?: { warn(...args: unknown[]): void } }
        ).console?.warn(`Skipping undecodable ${table} row`, error);
      }),
  };
}
