import { z } from "zod";
import {
  ExerciseSchema,
  PlanSchema,
  PlanRoutineSchema,
  RoutineSchema,
  RoutineExerciseSchema,
  WorkoutSchema,
  WorkoutExerciseSchema,
  SetSchema,
  SettingSchema,
} from "./schemas.ts";
import { SETTING_IDS, LOCAL_SETTINGS, validSetting } from "./settings.ts";

export const SYNC_LIMIT = 50;
const cursor = z.int().nonnegative();
const mutation = z.string().regex(/^[0-9a-f]{32}$/);
export const Snapshot = z.discriminatedUnion("table", [
  z.object({ table: z.literal("exercises"), row: ExerciseSchema }),
  z.object({ table: z.literal("plans"), row: PlanSchema }),
  z.object({ table: z.literal("plan_routines"), row: PlanRoutineSchema }),
  z.object({ table: z.literal("routines"), row: RoutineSchema }),
  z.object({
    table: z.literal("routine_exercises"),
    row: RoutineExerciseSchema,
  }),
  z.object({
    table: z.literal("workouts"),
    row: WorkoutSchema.refine((w) =>
      w.ended_at
        ? Date.parse(w.ended_at) >= Date.parse(w.started_at)
        : w.deleted_at !== null,
    ),
  }),
  z.object({
    table: z.literal("workout_exercises"),
    row: WorkoutExerciseSchema,
  }),
  z.object({ table: z.literal("sets"), row: SetSchema }),
  z.object({
    table: z.literal("settings"),
    row: SettingSchema.refine(
      (s) =>
        !LOCAL_SETTINGS.includes(s.key) &&
        SETTING_IDS[s.key as keyof typeof SETTING_IDS] === s.id &&
        (s.deleted_at !== null || validSetting(s)),
    ),
  }),
]);
export type Snapshot = z.infer<typeof Snapshot>;
export const SyncPush = z
  .strictObject({
    since: cursor,
    now: z.iso.datetime(),
    changes: z
      .array(z.object({ mutation }).and(Snapshot))
      .min(1)
      .max(SYNC_LIMIT),
  })
  .refine(
    ({ changes }) =>
      new Set(changes.map((c) => c.table + c.row.id)).size === changes.length &&
      new Set(changes.map((c) => c.mutation)).size === changes.length,
  );
export type SyncPush = z.infer<typeof SyncPush>;
// An expired deletion contains no diary payload. Keep only the identity
// and deletion time so a long-offline device cannot revive the old row.
const Expired = z.object({
  expired: z.literal(true),
  table: z.enum([
    "exercises",
    "plans",
    "plan_routines",
    "routines",
    "routine_exercises",
    "workouts",
    "workout_exercises",
    "sets",
    "settings",
  ]),
  row: z.object({ id: z.uuid(), deleted_at: z.iso.datetime() }),
});
const Remote = z.union([Expired, Snapshot]);
export type Remote = z.infer<typeof Remote>;
export const SyncResult = z.object({
  accepted: z.array(mutation).max(SYNC_LIMIT),
  conflicts: z.array(Remote).max(SYNC_LIMIT),
});
export type SyncResult = z.infer<typeof SyncResult>;
export const SyncPage = z.object({
  changes: z.array(Remote).max(SYNC_LIMIT),
  cursor,
  more: z.boolean(),
});
export type SyncPage = z.infer<typeof SyncPage>;

// Preserve the age of an offline edit. A clock correction can never put a
// write ahead of server receipt time.
export function orderedAt(updated: string, now: string, received: number) {
  return received - Math.max(0, Date.parse(now) - Date.parse(updated));
}
