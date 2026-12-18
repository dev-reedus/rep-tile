import {
  ExerciseSchema,
  PlanSchema,
  PlanRoutineSchema,
  RoutineExerciseSchema,
  RoutineSchema,
  SetSchema,
  SettingSchema,
  WorkoutExerciseSchema,
  WorkoutSchema,
} from "./schemas.ts";
import { z } from "zod";
import { TABLES, type TableName } from "./tables.ts";
import { SETTING_IDS } from "./settings.ts";

/** Bump on every change to the file's shape, with an upgrade step in importJson. */
export const FORMAT_VERSION = 3;

/** Synced tables in the file, parents before children (import order). */
export const EXPORT_TABLES = [
  "exercises",
  "routines",
  "plans",
  "plan_routines",
  "routine_exercises",
  "workouts",
  "workout_exercises",
  "sets",
] as const satisfies readonly TableName[];

export const ExportFileSchema = z.object({
  app: z.literal("reptile"),
  format_version: z.number().int().positive(),
  exported_at: z.string(),
  schema_version: z.number().int().positive(),
  data: z.object({
    exercises: z.array(ExerciseSchema),
    routines: z.array(RoutineSchema),
    plans: z.array(PlanSchema),
    plan_routines: z.array(PlanRoutineSchema),
    routine_exercises: z.array(RoutineExerciseSchema),
    workouts: z.array(WorkoutSchema),
    workout_exercises: z.array(WorkoutExerciseSchema),
    sets: z.array(SetSchema),
    settings: z.array(SettingSchema),
  }),
});
export type ExportFile = z.infer<typeof ExportFileSchema>;
export type ExportData = ExportFile["data"];

export function validExport(data: ExportData): boolean {
  const parents = new Map<string, Map<string, string | null>>();
  for (const table of EXPORT_TABLES) {
    const rows = new Map(data[table].map((r) => [r.id, r.deleted_at] as const));
    if (rows.size !== data[table].length) return false;
    parents.set(table, rows);
  }
  for (const table of EXPORT_TABLES) {
    for (const { column, table: parent } of TABLES[table].parents) {
      // Historical links to retired exercises and routines remain valid.
      const cascades = TABLES[parent].children.some(
        (ch) => ch.table === table && ch.column === column,
      );
      const parentRows = parents.get(parent);
      for (const row of data[table] as Record<string, unknown>[]) {
        const ref = row[column];
        if (row.deleted_at !== null || typeof ref !== "string") continue;
        const deleted = parentRows?.get(ref);
        if (deleted === undefined || (cascades && deleted !== null))
          return false;
      }
    }
  }
  const keys = new Set<string>();
  const ids = new Set<string>();
  for (const s of data.settings) {
    if (keys.has(s.key) || ids.has(s.id)) return false;
    keys.add(s.key);
    ids.add(s.id);
    if (!Object.hasOwn(SETTING_IDS, s.key)) continue;
    if (SETTING_IDS[s.key as keyof typeof SETTING_IDS] !== s.id) return false;
  }
  return true;
}
export function redactDeletedNotes<
  T extends { deleted_at: string | null; notes: string | null },
>(row: T): T {
  return row.deleted_at === null ? row : { ...row, notes: null };
}
