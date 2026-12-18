import { SETTING_IDS, SettingSchema, type Setting } from "@reptile/shared";
import type { DbContext } from "./context.ts";
import type { SqlDriver } from "./driver.ts";
import { recordChange, recordChanges } from "./outbox.ts";

export { SETTING_IDS };
export type SettingKey = keyof typeof SETTING_IDS;
export type SettingValue = Setting["value"];

export async function getSetting(
  ctx: DbContext,
  key: SettingKey,
): Promise<SettingValue | null> {
  const rows = await ctx.db.all<{ value: string }>(
    "SELECT value FROM settings WHERE id = ? AND deleted_at IS NULL",
    [SETTING_IDS[key]],
  );
  const raw = rows[0];
  return raw === undefined ? null : (JSON.parse(raw.value) as SettingValue);
}

/** Upserts a setting by key and queues it for sync. */
export async function setSetting(
  ctx: DbContext,
  key: SettingKey,
  value: SettingValue,
): Promise<void> {
  const now = ctx.now();
  const id = SETTING_IDS[key];
  const row = SettingSchema.parse({
    id,
    created_at: now,
    updated_at: now,
    deleted_at: null,
    user_id: null,
    key,
    value,
  });
  await ctx.db.transaction(async (tx) => {
    await tx.run(
      `INSERT INTO settings (id, created_at, updated_at, deleted_at, user_id, key, value)
       VALUES (?, ?, ?, NULL, NULL, ?, ?)
       ON CONFLICT (id) DO UPDATE SET
         value = excluded.value, updated_at = excluded.updated_at, deleted_at = NULL`,
      [
        row.id,
        row.created_at,
        row.updated_at,
        row.key,
        JSON.stringify(row.value),
      ],
    );
    await recordChange(tx, "settings", id, "upsert", now);
  });
}

/** Import or pull: writes whole setting rows as they are (sync columns included). */
export async function putSettings(
  tx: SqlDriver,
  rows: readonly Setting[],
  now: string | null,
): Promise<void> {
  for (const r of rows) {
    const row = SettingSchema.parse(r);
    await tx.run(
      `INSERT INTO settings (id, created_at, updated_at, deleted_at, user_id, key, value)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET created_at = excluded.created_at,
         updated_at = excluded.updated_at, deleted_at = excluded.deleted_at,
         user_id = excluded.user_id, value = excluded.value`,
      [
        row.id,
        row.created_at,
        row.updated_at,
        row.deleted_at,
        row.user_id,
        row.key,
        JSON.stringify(row.value),
      ],
    );
  }
  if (now === null) return; // Pulled snapshots must not re-enter the outbox.
  await recordChanges(
    tx,
    "settings",
    rows.map((r) => ({
      id: r.id,
      op: r.deleted_at === null ? "upsert" : "delete",
    })),
    now,
  );
}
