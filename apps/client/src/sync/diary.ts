import {
  LOCAL_SETTINGS,
  SYNC_LIMIT,
  SyncPush,
  SyncPage,
  SyncResult,
  type Remote,
} from "@reptile/shared";
import { CATALOG_BY_ID, libraryRow, SEEDS_BY_ID } from "@reptile/exercise-data";
import type { DbContext } from "../db/context.ts";
import type { SqlDriver } from "../db/driver.ts";
import { TABLES, type TableName } from "../db/tables.ts";
import { decodeRow } from "../db/codec.ts";
import { putRows, softDeleteCascade } from "../db/repository.ts";
import { putSettings } from "../db/settings.ts";

export class ActiveWorkout extends Error {}
export type Transport = {
  push: (batch: SyncPush) => Promise<unknown>;
  pull: (since: number) => Promise<unknown>;
};
export async function syncState(db: SqlDriver) {
  const [state] = await db.all<{
    rescanning: number;
    enabled: number;
    owner: string;
    cursor: number;
    last_sync_at: string | null;
  }>(
    "SELECT rescanning,enabled,owner,cursor,last_sync_at FROM sync_state WHERE id=1",
  );
  return state;
}

// One SQLite diary can belong to only one API origin and account.
async function bind(tx: SqlDriver, owner: string, manual: boolean) {
  const state = await syncState(tx);
  if (state) {
    if (state.owner !== owner) throw Error("Different diary owner");
    if (!state.enabled) {
      if (!manual) throw Error("Sync paused");
      await tx.run("UPDATE sync_state SET enabled=1 WHERE id=1");
    }
    return state.cursor;
  }
  if (!manual) throw Error("No consent");
  await tx.run("INSERT INTO sync_state(id,owner,cursor) VALUES(1,?,0)", [
    owner,
  ]);
  // Include older diaries even if their original outbox was incomplete.
  // Untouched bundled exercises are already present on every device.
  for (const table of [...Object.keys(TABLES), "settings"]) {
    await tx.run(
      `INSERT OR IGNORE INTO sync_outbox(table_name,row_id,op,created_at,mutation)
 SELECT ?,id,CASE WHEN deleted_at IS NULL THEN 'upsert' ELSE 'delete' END,updated_at,lower(hex(randomblob(16))) FROM ${table}
 ${table === "exercises" ? "WHERE is_custom=1" : ""}`,
      [table],
    );
  }
  return 0;
}

async function batch(tx: SqlDriver, since: number, now: string) {
  if (!(await syncState(tx))?.enabled) throw Error("Sync paused");
  if (
    (
      await tx.all(
        "SELECT 1 FROM workouts WHERE ended_at IS NULL AND deleted_at IS NULL LIMIT 1",
      )
    ).length
  )
    throw new ActiveWorkout();
  const changes = [];
  let bytes = 0;
  const encoder = new TextEncoder();
  const entries = await tx.all<{
    table_name: TableName | "settings";
    row_id: string;
    mutation: string;
  }>(
    `SELECT table_name,row_id,mutation FROM sync_outbox ORDER BY rowid LIMIT ?`,
    [SYNC_LIMIT],
  );
  for (const { table_name: table, row_id: id, mutation } of entries) {
    const spec = table === "settings" ? null : TABLES[table];
    if (table !== "settings" && !spec?.name)
      throw Error("Invalid outbox table");
    const [raw] = await tx.all(
      `SELECT * FROM ${spec?.name ?? "settings"} WHERE id=?`,
      [id],
    );
    if (!raw) throw Error("Missing outbox row");
    if (!spec && LOCAL_SETTINGS.includes(String(raw.key))) {
      await tx.run(
        "DELETE FROM sync_outbox WHERE table_name='settings' AND row_id=?",
        [id],
      );
      continue;
    }
    const row = spec
      ? decodeRow(spec, raw)
      : { ...raw, value: JSON.parse(String(raw.value)) as unknown };
    const change = { table, row, mutation };
    const size = encoder.encode(JSON.stringify(change)).length + 1;
    // Reserve room for the request envelope under Fastify's 1 MiB limit.
    if (bytes + size > 1024 * 1024 - 256 && changes.length) break;
    bytes += size;
    changes.push(change);
  }
  if (!changes.length) return null;
  return SyncPush.parse({ since, now, changes });
}

async function apply(tx: SqlDriver, change: Remote) {
  if ("expired" in change) {
    const table =
      change.table === "settings" ? "settings" : TABLES[change.table].name;
    await tx.run(
      `UPDATE ${table} SET deleted_at=?,updated_at=? WHERE id=? AND deleted_at IS NULL`,
      [change.row.deleted_at, change.row.deleted_at, change.row.id],
    );
    return;
  }
  const { table, row } = change;
  if (table === "settings") return putSettings(tx, [row], null);
  if (
    (
      await tx.all(
        "SELECT 1 FROM purged_rows WHERE table_name=? AND row_id=?",
        [table, row.id],
      )
    ).length
  )
    return;
  // An older version may have seeded this exercise without ever uploading it.
  const seedId =
    table === "exercises" && row.source === "seed"
      ? row.id
      : table === "workout_exercises" || table === "routine_exercises"
        ? row.exercise_id
        : undefined;
  if (seedId && !CATALOG_BY_ID.has(seedId)) {
    const seed = SEEDS_BY_ID.get(seedId);
    if (
      seed &&
      !(await tx.all("SELECT 1 FROM exercises WHERE id=?", [seedId])).length
    )
      await putRows(
        tx,
        "exercises",
        [libraryRow(seed, "1970-01-01T00:00:00.000Z")],
        null,
      );
  }
  if (table === "exercises" && row.source === "seed") {
    // Each installed catalog owns the descriptions and media.
    await tx.run(
      "UPDATE exercises SET updated_at=?,deleted_at=?,default_rest_sec=?,unit_override=?,bar_weight_value=?,bar_weight_unit=? WHERE id=? AND source='seed'",
      [
        row.updated_at,
        row.deleted_at,
        row.default_rest_sec,
        row.unit_override,
        row.bar_weight_value,
        row.bar_weight_unit,
        row.id,
      ],
    );
    return;
  }
  await putRows(tx, table, [row], null);
}

async function acknowledge(tx: SqlDriver, sent: SyncPush, result: SyncResult) {
  for (const { table, row, mutation } of sent.changes) {
    const winner = result.conflicts.find(
      (c) => c.table === table && c.row.id === row.id,
    );
    if (!winner && !result.accepted.includes(mutation))
      throw Error("Missing acknowledgement");
    const key = [table, row.id, mutation];
    // An edit during the request has a new mutation even in the same millisecond.
    if (
      !(
        await tx.all(
          "SELECT 1 FROM sync_outbox WHERE table_name=? AND row_id=? AND mutation=?",
          key,
        )
      ).length
    )
      continue;
    if (winner) await apply(tx, winner);
    await tx.run(
      "DELETE FROM sync_outbox WHERE table_name=? AND row_id=? AND mutation=?",
      key,
    );
  }
}

// A phone deleting a parent cannot know about children created offline on
// another device. Finish the cascade only after all pages have arrived.
async function reconcileDeletes(tx: SqlDriver) {
  let repaired = false;
  for (const parent of Object.values(TABLES)) {
    for (const { table, column } of parent.children) {
      const rows = await tx.all<{
        id: string;
        updated_at: string;
        deleted_at: string;
      }>(
        `SELECT child.id,child.updated_at,parent.deleted_at FROM ${table} child
        JOIN ${parent.name} parent ON parent.id=child.${column}
        WHERE child.deleted_at IS NULL AND parent.deleted_at IS NOT NULL`,
      );
      for (const row of rows) {
        await softDeleteCascade(
          tx,
          TABLES[table],
          row.id,
          row.deleted_at,
          row.updated_at,
        );
        repaired = true;
      }
    }
  }
  return repaired;
}

export async function syncDiary(
  ctx: DbContext,
  owner: string,
  api: Transport,
  manual = true,
) {
  const db = ctx.db;
  let since = await db.transaction((tx) => bind(tx, owner, manual));
  let rescan = since === 0 || !!(await syncState(db))?.rescanning;
  for (;;) {
    const sent = await db.transaction((tx) => batch(tx, since, ctx.now()));
    if (sent) {
      const result = SyncResult.parse(await api.push(sent));
      await db.transaction((tx) => acknowledge(tx, sent, result));
      continue;
    }
    const page = SyncPage.parse(await api.pull(since));
    if (
      page.cursor < since ||
      ((page.more || page.changes.length > 0) && page.cursor === since)
    )
      throw Error("Invalid sync cursor");
    if (!rescan && page.changes.some((change) => "expired" in change)) {
      await db.run("UPDATE sync_state SET cursor=0,rescanning=1 WHERE id=1");
      since = 0;
      rescan = true;
      continue;
    }
    const committed = await db.transaction(async (tx) => {
      if (!(await syncState(tx))?.enabled) throw Error("Sync paused");
      // Restart the push if an edit landed in flight. Never advance past a
      // remote change until its conflict with the queued local row is resolved.
      if ((await tx.all("SELECT 1 FROM sync_outbox LIMIT 1")).length)
        return false;
      for (const change of page.changes) await apply(tx, change);
      const repaired = !page.more && (await reconcileDeletes(tx));
      await tx.run(
        "UPDATE sync_state SET cursor=?,rescanning=?,last_sync_at=coalesce(?,last_sync_at) WHERE id=1",
        [
          page.cursor,
          rescan && page.more ? 1 : 0,
          page.more || repaired ? null : ctx.now(),
        ],
      );
      return { repaired };
    });
    if (!committed) continue;
    since = page.cursor;
    if (!page.more && !committed.repaired) return;
  }
}
