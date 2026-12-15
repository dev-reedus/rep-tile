export type SqlValue = string | number | null;
export type Row = Record<string, SqlValue>;

/** A platform connection (Capacitor SQLite, node:sqlite in tests). */
export interface RawConnection {
  run(sql: string, params: readonly SqlValue[]): Promise<void>;
  all(sql: string, params: readonly SqlValue[]): Promise<Row[]>;
}

export interface SqlDriver {
  run(sql: string, params?: readonly SqlValue[]): Promise<void>;
  all<T extends Row = Row>(
    sql: string,
    params?: readonly SqlValue[],
  ): Promise<T[]>;
  /** Runs fn in one transaction; rolls back and rethrows if it throws. */
  transaction<T>(fn: (tx: SqlDriver) => Promise<T>): Promise<T>;
}

/**
 * Driver for one open transaction: runs directly on the connection, and
 * refuses calls once the transaction has finished (a leaked handle would
 * otherwise slip past the queue into someone else's transaction).
 */
function transactionScoped(conn: RawConnection): {
  tx: SqlDriver;
  finish: () => void;
} {
  let finished = false;
  const guard = (): void => {
    if (finished)
      throw new Error(
        "Transaction already finished; use the driver, not a kept tx",
      );
  };
  const tx: SqlDriver = {
    run: async (sql, params = []) => {
      guard();
      await conn.run(sql, params);
    },
    all: async <T extends Row = Row>(
      sql: string,
      params: readonly SqlValue[] = [],
    ) => {
      guard();
      return (await conn.all(sql, params)) as T[];
    },
    // Already inside a transaction: join it (no savepoints).
    transaction: (fn) => {
      guard();
      return fn(tx);
    },
  };
  return { tx, finish: () => (finished = true) };
}

/**
 * Wraps a single connection. Top-level calls run one at a time, so a call
 * made while a transaction is open waits for it instead of joining it.
 */
export function createDriver(conn: RawConnection): SqlDriver {
  let queue: Promise<unknown> = Promise.resolve();

  const enqueue = <T>(job: () => Promise<T>): Promise<T> => {
    const result = queue.then(job, job);
    queue = result.catch(() => undefined);
    return result;
  };

  return {
    run: (sql, params = []) => enqueue(() => conn.run(sql, params)),
    all: <T extends Row = Row>(sql: string, params: readonly SqlValue[] = []) =>
      enqueue(async () => (await conn.all(sql, params)) as T[]),
    transaction: <T>(fn: (tx: SqlDriver) => Promise<T>) =>
      enqueue(async () => {
        const { tx, finish } = transactionScoped(conn);
        await conn.run("BEGIN", []);
        try {
          const result = await fn(tx);
          await conn.run("COMMIT", []);
          return result;
        } catch (error) {
          try {
            await conn.run("ROLLBACK", []);
          } catch {
            // SQLite may already have rolled back (e.g. disk full); the
            // original error is the one worth reporting.
          }
          throw error;
        } finally {
          finish();
        }
      }),
  };
}
