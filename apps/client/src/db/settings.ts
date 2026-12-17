import { SettingSchema, type Setting } from "@reptile/shared";
import type { DbContext } from "./context.ts";
import type { SqlDriver } from "./driver.ts";
import { recordChange, recordChanges } from "./outbox.ts";

/**
 * Fixed id per setting key (like seed exercises), so every device writes the
 * same row for a key and last-write-wins sync works per setting.
 * Never change an id once shipped; add new keys at the end.
 */
export const SETTING_IDS = {
  weight_unit: "01a277b5-1291-776d-9c22-bbaf02a61f67",
  theme: "01a277b5-1293-752f-bd46-63f079959f5c",
  language: "01a277b5-1293-752f-bd46-63f079959f5d",
  weight_step: "01a277b5-1293-752f-bd46-63f079959f5e",
  bar_weight: "01a277b5-1293-752f-bd46-63f079959f5f",
  plates: "01a277b5-1293-752f-bd46-63f079959f60",
  rest_defaults: "01a277b5-1293-752f-bd46-63f079959f61",
  e1rm_formula: "01a277b5-1293-752f-bd46-63f079959f62",
  keep_awake: "01a277b5-1293-752f-bd46-63f079959f63",
  last_backup_at: "01a277b5-1293-752f-bd46-63f079959f64",
  rest_vibration: "01a277b5-1293-752f-bd46-63f079959f65",
  rest_sound: "01a277b5-1293-752f-bd46-63f079959f66",
  plates_unit: "01a277b5-1293-752f-bd46-63f079959f67",
  backup_reminder_dismissed_at: "01a277b5-1293-752f-bd46-63f079959f68",
  /** Device-local: the bundled exercise catalog version last synced into the DB. */
  catalog_version: "01a277b5-1293-752f-bd46-63f079959f69",
  favorite_exercises: "01a277b5-1293-752f-bd46-63f079959f6a",
} as const;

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

/** Import only: writes whole setting rows as they are (sync columns included). */
export async function putSettings(
  tx: SqlDriver,
  rows: readonly Setting[],
  now: string,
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
