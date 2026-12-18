import {
  decodeRow,
  decodeRows,
  encodeRow,
  encodeValue,
  normalizeTimestamps,
} from "./codec.ts";
import type { DbContext } from "./context.ts";
import type { SqlDriver, SqlValue } from "./driver.ts";
import { IntegrityError, NotFoundError } from "./errors.ts";
import { recordChange, recordChanges } from "./outbox.ts";
import {
  TABLES,
  type RowTypes,
  type TableName,
  type TableSpec,
} from "./tables.ts";

export type { TableName } from "./tables.ts";
export type RowOf<N extends TableName> = RowTypes[N];
type SyncColumnName =
  "id" | "created_at" | "updated_at" | "deleted_at" | "user_id";
export type NewRow<N extends TableName> = Omit<RowOf<N>, SyncColumnName>;

const placeholders = (n: number): string =>
  Array.from({ length: n }, () => "?").join(", ");

function assertColumn(spec: TableSpec, column: string): void {
  if (!spec.columns.includes(column)) {
    throw new Error(`Unknown column ${column} on ${spec.name}`);
  }
}

async function fetchRow(
  db: SqlDriver,
  spec: TableSpec,
  id: string,
  includeDeleted: boolean,
): Promise<unknown> {
  const rows = await db.all(
    `SELECT * FROM ${spec.name} WHERE id = ?${includeDeleted ? "" : " AND deleted_at IS NULL"}`,
    [id],
  );
  const raw = rows[0];
  return raw === undefined ? null : decodeRow(spec, raw);
}

async function checkParents(
  tx: SqlDriver,
  spec: TableSpec,
  row: Record<string, unknown>,
  only?: readonly string[],
): Promise<void> {
  for (const { column, table } of spec.parents) {
    if (only !== undefined && !only.includes(column)) continue;
    const value = row[column];
    if (value === null || value === undefined) continue;
    const found = await tx.all<{ deleted_at: string | null }>(
      `SELECT deleted_at FROM ${table} WHERE id = ?`,
      [value as SqlValue],
    );
    const parent = found[0];
    if (parent === undefined || parent.deleted_at !== null) {
      throw new IntegrityError(
        `${spec.name}.${column} references a missing or deleted ${table} row`,
      );
    }
  }
}

export async function insertRow<N extends TableName>(
  ctx: DbContext,
  table: N,
  input: NewRow<N>,
): Promise<RowOf<N>> {
  const spec = TABLES[table];
  const now = ctx.now();
  const row = spec.schema.parse(
    normalizeTimestamps(spec, {
      ...input,
      id: ctx.newId(),
      created_at: now,
      updated_at: now,
      deleted_at: null,
      user_id: null,
    }),
  ) as Record<string, unknown>;

  await ctx.db.transaction(async (tx) => {
    await checkParents(tx, spec, row);
    await tx.run(
      `INSERT INTO ${spec.name} (${spec.columns.join(", ")}) VALUES (${placeholders(spec.columns.length)})`,
      encodeRow(spec, row),
    );
    await recordChange(tx, spec.name, row.id as string, "upsert", now);
  });
  return row as RowOf<N>;
}

// Merge compares updated_at strictly. A repeated or corrected wall clock
// must not let an earlier backup win over a local change.
function nextUpdate(now: string, previous: string): string {
  return new Date(
    Math.max(Date.parse(now), Date.parse(previous) + 1),
  ).toISOString();
}

export async function updateRow<N extends TableName>(
  ctx: DbContext,
  table: N,
  id: string,
  patch: Partial<NewRow<N>>,
): Promise<RowOf<N>> {
  const spec = TABLES[table];
  return ctx.db.transaction(async (tx) => {
    const existing = (await fetchRow(tx, spec, id, false)) as Record<
      string,
      unknown
    > | null;
    if (existing === null)
      throw new NotFoundError(`${spec.name} ${id} not found`);

    const now = nextUpdate(ctx.now(), existing.updated_at as string);
    // Sync columns always come from the stored row, never the patch.
    const row = spec.schema.parse(
      normalizeTimestamps(spec, {
        ...existing,
        ...patch,
        id: existing.id,
        created_at: existing.created_at,
        deleted_at: null,
        user_id: existing.user_id,
        updated_at: now,
      }),
    ) as Record<string, unknown>;

    await checkParents(tx, spec, row, Object.keys(patch));
    const cols = spec.columns.filter((c) => c !== "id");
    await tx.run(
      `UPDATE ${spec.name} SET ${cols.map((c) => `${c} = ?`).join(", ")} WHERE id = ?`,
      [...cols.map((c) => encodeValue(spec, c, row[c])), id],
    );
    await recordChange(tx, spec.name, id, "upsert", now);
    return row as RowOf<N>;
  });
}

/** Soft-deletes a row and its live children, inside an open transaction. */
export async function softDeleteCascade(
  tx: SqlDriver,
  spec: TableSpec,
  id: string,
  now: string,
  previous: string,
): Promise<void> {
  // Undo groups the cascade by deleted_at. Only updated_at varies per row.
  const updated = nextUpdate(now, previous);
  await tx.run(
    `UPDATE ${spec.name} SET deleted_at = ?, updated_at = ? WHERE id = ?`,
    [now, updated, id],
  );
  await recordChange(tx, spec.name, id, "delete", updated);
  for (const child of spec.children) {
    const childSpec = TABLES[child.table];
    const rows = await tx.all<{ id: string; updated_at: string }>(
      `SELECT id, updated_at FROM ${childSpec.name} WHERE ${child.column} = ? AND deleted_at IS NULL`,
      [id],
    );
    for (const r of rows)
      await softDeleteCascade(tx, childSpec, r.id, now, r.updated_at);
  }
}

/**
 * Import or pull: writes whole rows as they are, sync columns included (no new
 * id or timestamps), inserting or overwriting by id. Validates every row
 * before writing any; parents are not checked (the importer checks them
 * once everything is in). Batched: a phone's SQLite bridge pays per call.
 */
export async function putRows(
  tx: SqlDriver,
  table: TableName,
  rows: readonly Record<string, unknown>[],
  now: string | null,
): Promise<void> {
  if (rows.length === 0) return;
  const spec = TABLES[table];
  const valid = rows.map(
    (r) =>
      spec.schema.parse(normalizeTimestamps(spec, r)) as Record<
        string,
        unknown
      >,
  );
  const cols = spec.columns;
  const size = Math.max(1, Math.floor(900 / cols.length));
  const updates = cols
    .filter((c) => c !== "id")
    .map((c) => `${c} = excluded.${c}`)
    .join(", ");
  for (let i = 0; i < valid.length; i += size) {
    const chunk = valid.slice(i, i + size);
    await tx.run(
      `INSERT INTO ${spec.name} (${cols.join(", ")}) VALUES ${chunk.map(() => `(${placeholders(cols.length)})`).join(", ")}
       ON CONFLICT (id) DO UPDATE SET ${updates}`,
      chunk.flatMap((r) => encodeRow(spec, r)),
    );
  }
  if (now === null) return; // Pulled snapshots must not re-enter the outbox.
  await recordChanges(
    tx,
    spec.name,
    valid.map((r) => ({
      id: r.id as string,
      op: r.deleted_at === null ? "upsert" : "delete",
    })),
    now,
  );
}

/** Soft-deletes a row and its children. Already deleted: no-op. */
export async function softDeleteRow(
  ctx: DbContext,
  table: TableName,
  id: string,
): Promise<void> {
  const spec = TABLES[table];
  const now = ctx.now();
  await ctx.db.transaction(async (tx) => {
    const found = await tx.all<{
      deleted_at: string | null;
      updated_at: string;
    }>(`SELECT deleted_at, updated_at FROM ${spec.name} WHERE id = ?`, [id]);
    const row = found[0];
    if (row === undefined)
      throw new NotFoundError(`${spec.name} ${id} not found`);
    if (row.deleted_at !== null) return;
    await softDeleteCascade(tx, spec, id, now, row.updated_at);
  });
}

async function restoreCascade(
  tx: SqlDriver,
  spec: TableSpec,
  id: string,
  deletedAt: string,
  now: string,
  previous: string,
): Promise<void> {
  if (
    (
      await tx.all(
        "SELECT 1 FROM purged_rows WHERE table_name = ? AND row_id = ?",
        [spec.name, id],
      )
    ).length
  )
    return;
  const updated = nextUpdate(now, previous);
  await tx.run(
    `UPDATE ${spec.name} SET deleted_at = NULL, updated_at = ? WHERE id = ?`,
    [updated, id],
  );
  await recordChange(tx, spec.name, id, "upsert", updated);
  for (const child of spec.children) {
    const childSpec = TABLES[child.table];
    // Only children deleted together with this row; ones deleted earlier
    // on their own stay deleted.
    const rows = await tx.all<{ id: string; updated_at: string }>(
      `SELECT id, updated_at FROM ${childSpec.name} WHERE ${child.column} = ? AND deleted_at = ?`,
      [id, deletedAt],
    );
    for (const r of rows)
      await restoreCascade(tx, childSpec, r.id, deletedAt, now, r.updated_at);
  }
}

/** Undoes softDeleteRow: restores the row and the children deleted with it. */
export async function restoreRow(
  ctx: DbContext,
  table: TableName,
  id: string,
): Promise<void> {
  const spec = TABLES[table];
  const now = ctx.now();
  await ctx.db.transaction(async (tx) => {
    const found = await tx.all<{
      deleted_at: string | null;
      updated_at: string;
    }>(`SELECT deleted_at, updated_at FROM ${spec.name} WHERE id = ?`, [id]);
    const row = found[0];
    if (row === undefined)
      throw new NotFoundError(`${spec.name} ${id} not found`);
    if (row.deleted_at === null) return;
    await restoreCascade(tx, spec, id, row.deleted_at, now, row.updated_at);
  });
}

export async function getRow<N extends TableName>(
  ctx: DbContext,
  table: N,
  id: string,
  opts: { includeDeleted?: boolean } = {},
): Promise<RowOf<N> | null> {
  return (await fetchRow(
    ctx.db,
    TABLES[table],
    id,
    opts.includeDeleted ?? false,
  )) as RowOf<N> | null;
}

export async function listRows<N extends TableName>(
  ctx: DbContext,
  table: N,
  opts: {
    where?: Partial<RowOf<N>>;
    includeDeleted?: boolean;
    orderBy?: string;
  } = {},
): Promise<RowOf<N>[]> {
  const spec = TABLES[table];
  const clauses: string[] = [];
  const params: SqlValue[] = [];
  for (const [column, value] of Object.entries(opts.where ?? {})) {
    if (value === undefined) continue;
    assertColumn(spec, column);
    if (value === null) {
      clauses.push(`${column} IS NULL`);
    } else {
      clauses.push(`${column} = ?`);
      params.push(encodeValue(spec, column, value));
    }
  }
  if (opts.includeDeleted !== true) clauses.push("deleted_at IS NULL");

  let orderBy = spec.columns.includes("position")
    ? "position, id"
    : "created_at, id";
  if (opts.orderBy !== undefined) {
    assertColumn(spec, opts.orderBy);
    orderBy = `${opts.orderBy}, id`;
  }

  const where = clauses.length > 0 ? ` WHERE ${clauses.join(" AND ")}` : "";
  const rows = await ctx.db.all(
    `SELECT * FROM ${spec.name}${where} ORDER BY ${orderBy}`,
    params,
  );
  return decodeRows(spec, rows, ctx.onInvalidRow) as RowOf<N>[];
}
