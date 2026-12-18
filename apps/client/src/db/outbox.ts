import type { SqlDriver } from "./driver.ts";

export type OutboxOp = "upsert" | "delete";
export type OutboxEntry = {
  table_name: string;
  row_id: string;
  op: OutboxOp;
  created_at: string;
};

/** One entry per changed row; the latest op and time win. */
export async function recordChange(
  tx: SqlDriver,
  table: string,
  rowId: string,
  op: OutboxOp,
  now: string,
): Promise<void> {
  await tx.run(
    `INSERT INTO sync_outbox (table_name, row_id, op, created_at,mutation) VALUES (?, ?, ?, ?,lower(hex(randomblob(16))))
     ON CONFLICT (table_name, row_id) DO UPDATE SET op = excluded.op, created_at = excluded.created_at,mutation=excluded.mutation`,
    [table, rowId, op, now],
  );
}

/** recordChange for many rows of one table, in batched statements. */
export async function recordChanges(
  tx: SqlDriver,
  table: string,
  changes: readonly { id: string; op: OutboxOp }[],
  now: string,
): Promise<void> {
  for (let i = 0; i < changes.length; i += 200) {
    const chunk = changes.slice(i, i + 200);
    await tx.run(
      `INSERT INTO sync_outbox (table_name, row_id, op, created_at,mutation) VALUES ${chunk.map(() => "(?, ?, ?, ?,lower(hex(randomblob(16))))").join(", ")}
       ON CONFLICT (table_name, row_id) DO UPDATE SET op = excluded.op, created_at = excluded.created_at,mutation=excluded.mutation`,
      chunk.flatMap((c) => [table, c.id, c.op, now]),
    );
  }
}

export function listOutbox(db: SqlDriver): Promise<OutboxEntry[]> {
  return db.all<OutboxEntry>(
    "SELECT table_name, row_id, op, created_at FROM sync_outbox ORDER BY created_at, rowid",
  );
}
