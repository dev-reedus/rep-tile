import { uuidv7 } from "@reptile/shared";
import type { SqlDriver } from "./driver.ts";

/** Everything a repository needs; clock and ids are injectable for tests. */
export type DbContext = {
  db: SqlDriver;
  /** ISO UTC timestamp. */
  now: () => string;
  newId: () => string;
};

export function createContext(
  db: SqlDriver,
  opts: { now?: () => string; newId?: () => string } = {},
): DbContext {
  return {
    db,
    now: opts.now ?? (() => new Date().toISOString()),
    newId: opts.newId ?? uuidv7,
  };
}
