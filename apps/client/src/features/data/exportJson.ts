import { readExport } from "./importJson.ts";
import { SettingSchema } from "@reptile/shared";
import type { DbContext } from "../../db/context.ts";
import { withTransaction } from "../../db/transaction.ts";
import { MIGRATIONS } from "../../db/migrations.ts";
import { listRows } from "../../db/repository.ts";
import {
  EXPORT_TABLES,
  FORMAT_VERSION,
  LOCAL_SETTINGS,
  type ExportData,
  type ExportFile,
} from "./format.ts";

type RawSetting = {
  id: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  user_id: string | null;
  key: string;
  value: string;
};

async function exportSettings(ctx: DbContext): Promise<ExportData["settings"]> {
  const rows = await ctx.db.all<RawSetting>(
    "SELECT id, created_at, updated_at, deleted_at, user_id, key, value FROM settings ORDER BY key",
  );
  const out: ExportData["settings"] = [];
  for (const r of rows) {
    if (LOCAL_SETTINGS.includes(r.key)) continue;
    const parsed = SettingSchema.safeParse({
      ...r,
      value: JSON.parse(r.value) as unknown,
    });
    if (parsed.success) out.push(parsed.data);
    else ctx.onInvalidRow("settings", r, parsed.error);
  }
  return out;
}

/** Every synced row, tombstones included, plus the portable settings. */
export async function buildExport(ctx: DbContext): Promise<ExportFile> {
  // List screens can skip a corrupt row. A recovery file must never silently lose one.
  return withTransaction(
    {
      ...ctx,
      onInvalidRow: (table) => {
        throw new Error(`Cannot back up an unreadable row in ${table}`);
      },
    },
    snapshot,
  );
}

/** Validate the exact bytes before sharing a backup or saving a safety copy. */
export function checkedBackupText(file: ExportFile): string {
  const text = JSON.stringify(file);
  if (!readExport(text).ok) throw new Error("Backup failed validation");
  return text;
}

function redactDeletedNotes<
  T extends { deleted_at: string | null; notes: string | null },
>(row: T): T {
  return row.deleted_at === null ? row : { ...row, notes: null };
}

async function snapshot(ctx: DbContext): Promise<ExportFile> {
  const all = async <N extends (typeof EXPORT_TABLES)[number]>(table: N) =>
    listRows(ctx, table, { includeDeleted: true, orderBy: "id" });
  return {
    app: "reptile",
    format_version: FORMAT_VERSION,
    exported_at: ctx.now(),
    schema_version: MIGRATIONS.at(-1)?.version ?? 0,
    data: {
      exercises: await all("exercises"),
      plans: await all("plans"),
      plan_routines: await all("plan_routines"),
      routines: (await all("routines")).map(redactDeletedNotes),
      routine_exercises: await all("routine_exercises"),
      workouts: (await all("workouts")).map(redactDeletedNotes),
      workout_exercises: (await all("workout_exercises")).map(
        redactDeletedNotes,
      ),
      sets: await all("sets"),
      settings: await exportSettings(ctx),
    },
  };
}
