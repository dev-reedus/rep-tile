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

/** Driver that runs directly on the connection, inside an open transaction. */
function transactionScoped(conn: RawConnection): SqlDriver {
  const tx: SqlDriver = {
    run: (sql, params = []) => conn.run(sql, params),
    all: async <T extends Row = Row>(
      sql: string,
      params: readonly SqlValue[] = [],
    ) => (await conn.all(sql, params)) as T[],
    // Already inside a transaction: join it (no savepoints).
    transaction: (fn) => fn(tx),
  };
  return tx;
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

  const inner = transactionScoped(conn);

  return {
    run: (sql, params = []) => enqueue(() => conn.run(sql, params)),
    all: <T extends Row = Row>(sql: string, params: readonly SqlValue[] = []) =>
      enqueue(() => inner.all<T>(sql, params)),
    transaction: <T>(fn: (tx: SqlDriver) => Promise<T>) =>
      enqueue(async () => {
        await conn.run("BEGIN", []);
        try {
          const result = await fn(inner);
          await conn.run("COMMIT", []);
          return result;
        } catch (error) {
          await conn.run("ROLLBACK", []);
          throw error;
        }
      }),
  };
}
