import type { DbContext } from "../db/context.ts";

/**
 * Wraps a test context so reads (`db.all`) can be held back or made to fail,
 * to test what the screens do while the database is slow or broken.
 */
export function controlledDb(base: DbContext) {
  let gate: Promise<void> | null = null;
  let open: () => void = () => undefined;
  let fail: ((sql: string) => boolean) | null = null;
  const all = async (sql: string, ...rest: unknown[]) => {
    if (gate !== null) await gate;
    if (fail?.(sql) === true) throw new Error("read failed");
    return (base.db.all as (s: string, ...r: unknown[]) => Promise<unknown[]>)(
      sql,
      ...rest,
    );
  };
  const db = new Proxy(base.db, {
    get(target, key) {
      if (key === "all") return all;
      const value: unknown = Reflect.get(target, key);
      return typeof value === "function"
        ? (value as (...a: unknown[]) => unknown).bind(target)
        : value;
    },
  });
  return {
    ctx: { ...base, db },
    /** Reads wait until `release`. */
    hold() {
      gate = new Promise<void>((r) => {
        open = r;
      });
    },
    release() {
      gate = null;
      open();
    },
    /** Reads whose SQL matches fail (null: none do). */
    failWhen(pred: ((sql: string) => boolean) | null) {
      fail = pred;
    },
  };
}
