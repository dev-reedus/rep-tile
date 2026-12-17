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
} from "@reptile/shared";
import { z } from "zod";
import type { TableName } from "../../db/tables.ts";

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

/** Settings tied to this device or to backups: never exported or imported. */
export const LOCAL_SETTINGS: readonly string[] = [
  "last_backup_at",
  "backup_reminder_dismissed_at",
  "catalog_version",
];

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

export type ContentCounts = {
  workouts: number;
  plans: number;
  routines: number;
  customExercises: number;
};

/** What a file (or the phone) holds, live rows only. */
export function contentCounts(data: ExportData): ContentCounts {
  const live = <T extends { deleted_at: string | null }>(rows: T[]) =>
    rows.filter((r) => r.deleted_at === null);
  return {
    workouts: live(data.workouts).length,
    plans: live(data.plans).length,
    routines: live(data.routines).length,
    customExercises: live(data.exercises).filter((e) => e.is_custom).length,
  };
}

/** reptile-2026-12-16.json / reptile-sets-2026-12-16.csv, by the local date. */
export function exportFileName(kind: "json" | "csv", now: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  const day = `${String(now.getFullYear())}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
  return kind === "json" ? `reptile-${day}.json` : `reptile-sets-${day}.csv`;
}
