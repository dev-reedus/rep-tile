import { z } from "zod";

// ---- Enums ----

export const SetTypeSchema = z.enum(["warmup", "working", "drop", "failure"]);
export type SetType = z.infer<typeof SetTypeSchema>;

export const WeightUnitSchema = z.enum(["kg", "lb"]);

export const ExerciseSourceSchema = z.enum(["seed", "user"]);
export type ExerciseSource = z.infer<typeof ExerciseSourceSchema>;

export const EquipmentSchema = z.enum([
  "barbell",
  "dumbbell",
  "machine",
  "cable",
  "kettlebell",
  "bodyweight",
  "band",
  "other",
]);
export type Equipment = z.infer<typeof EquipmentSchema>;

export const MuscleSchema = z.enum([
  "chest",
  "front_delts",
  "side_delts",
  "rear_delts",
  "biceps",
  "triceps",
  "forearms",
  "traps",
  "upper_back",
  "lats",
  "lower_back",
  "abs",
  "obliques",
  "glutes",
  "quads",
  "hamstrings",
  "adductors",
  "abductors",
  "calves",
  "hip_flexors",
  "serratus",
]);
export type Muscle = z.infer<typeof MuscleSchema>;

// ---- Building blocks ----

const timestamp = z.iso.datetime();
const nonNegInt = z.int().min(0);

/** Columns shared by every synced table (AGENT.md §5.1). */
export const SyncColumns = z.object({
  // Any UUID version: seed exercises use fixed, hard-coded ids.
  id: z.uuid(),
  created_at: timestamp,
  updated_at: timestamp,
  deleted_at: timestamp.nullable(),
  user_id: z.uuid().nullable(),
});
export type SyncColumns = z.infer<typeof SyncColumns>;

// ---- Entities ----

// Both SQLite rows and older backups can contain the former map regions.
const storedMuscle = z.preprocess((value) => {
  if (value === "ankles" || value === "shins" || value === "feet")
    return "calves";
  if (value === "neck") return "traps";
  return value;
}, MuscleSchema);

export const ExerciseSchema = SyncColumns.extend({
  name: z.string().min(1),
  aliases: z.array(z.string()),
  equipment: EquipmentSchema,
  primary_muscles: z.array(storedMuscle),
  secondary_muscles: z.array(storedMuscle),
  is_custom: z.boolean(),
  default_rest_sec: nonNegInt,
  unit_override: WeightUnitSchema.nullable(),
  image_key: z.string().nullable(),
  source: ExerciseSourceSchema,
  /** The bar this exercise uses (plate calculator); both or neither. */
  bar_weight_value: z.number().positive().nullable(),
  bar_weight_unit: WeightUnitSchema.nullable(),
}).overwrite((row) => {
  const primary = new Set(row.primary_muscles);
  const secondary = new Set(row.secondary_muscles);
  for (const muscle of primary) secondary.delete(muscle);
  if (
    primary.size === row.primary_muscles.length &&
    secondary.size === row.secondary_muscles.length
  )
    return row;
  return {
    ...row,
    primary_muscles: [...primary],
    secondary_muscles: [...secondary],
  };
});
export type Exercise = z.infer<typeof ExerciseSchema>;

export const PlanSchema = SyncColumns.extend({
  name: z.string().trim().min(1).max(60),
});
export type Plan = z.infer<typeof PlanSchema>;

export const PlanRoutineSchema = SyncColumns.extend({
  plan_id: z.uuid(),
  routine_id: z.uuid(),
  position: nonNegInt,
});
export type PlanRoutine = z.infer<typeof PlanRoutineSchema>;

export const RoutineSchema = SyncColumns.extend({
  name: z.string().min(1),
  notes: z.string().nullable(),
  position: nonNegInt,
});
export type Routine = z.infer<typeof RoutineSchema>;

/** Unrefined, so .omit/.partial/.pick work for derived (form, patch) schemas. */
export const RoutineExerciseBaseSchema = SyncColumns.extend({
  routine_id: z.uuid(),
  exercise_id: z.uuid(),
  position: nonNegInt,
  target_sets: nonNegInt,
  target_reps_min: nonNegInt,
  target_reps_max: nonNegInt,
  progression_step: z
    .number()
    .positive()
    .multipleOf(0.01)
    .nullable()
    .optional(),
  rest_sec: nonNegInt,
  group_id: z.uuid().nullable(),
});

export const RoutineExerciseSchema = RoutineExerciseBaseSchema.refine(
  (r) => r.target_reps_min <= r.target_reps_max,
  {
    error: "target_reps_min must be <= target_reps_max",
    path: ["target_reps_min"],
  },
);
export type RoutineExercise = z.infer<typeof RoutineExerciseSchema>;

export const WorkoutSchema = SyncColumns.extend({
  started_at: timestamp,
  ended_at: timestamp.nullable(),
  local_date: z.iso.date(),
  timezone: z.string().min(1),
  routine_id: z.uuid().nullable(),
  notes: z.string().nullable(),
  /** The workout's own title (v2); null = untitled. */
  title: z.string().min(1).nullable(),
});
export type Workout = z.infer<typeof WorkoutSchema>;

export const WorkoutExerciseSchema = SyncColumns.extend({
  workout_id: z.uuid(),
  exercise_id: z.uuid(),
  position: nonNegInt,
  notes: z.string().nullable(),
  group_id: z.uuid().nullable(),
});
export type WorkoutExercise = z.infer<typeof WorkoutExerciseSchema>;

export const SetSchema = SyncColumns.extend({
  workout_exercise_id: z.uuid(),
  position: nonNegInt,
  set_type: SetTypeSchema,
  // Added load for bodyweight exercises: negative = assisted, null = none.
  weight_value: z.number().nullable(),
  weight_unit: WeightUnitSchema,
  reps: nonNegInt.nullable(),
  duration_sec: nonNegInt.nullable().optional(),
  distance_m: nonNegInt.nullable().optional(),
  rir: z.int().min(0).max(5).nullable(),
  completed_at: timestamp.nullable(),
});
export type WorkoutSet = z.infer<typeof SetSchema>;

export const SettingSchema = SyncColumns.extend({
  key: z.string().min(1),
  value: z.json(),
});
export type Setting = z.infer<typeof SettingSchema>;
