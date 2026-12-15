import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import type { RawConnection, Row, SqlValue } from "../driver.ts";

/** Test-only RawConnection on Node's built-in SQLite. */
export function nodeConnection(
  path = ":memory:",
): RawConnection & { close(): void } {
  const db = new DatabaseSync(path);
  const args = (params: readonly SqlValue[]): SQLInputValue[] => [...params];
  return {
    run(sql, params) {
      db.prepare(sql).run(...args(params));
      return Promise.resolve();
    },
    all(sql, params) {
      return Promise.resolve(db.prepare(sql).all(...args(params)) as Row[]);
    },
    close() {
      db.close();
    },
  };
}
