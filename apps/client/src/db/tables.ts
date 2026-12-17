import {
  ExerciseSchema,
  PlanSchema,
  PlanRoutineSchema,
  type Plan,
  type PlanRoutine,
  RoutineExerciseBaseSchema,
  RoutineExerciseSchema,
  RoutineSchema,
  SetSchema,
  WorkoutExerciseSchema,
  WorkoutSchema,
  type Exercise,
  type Routine,
  type RoutineExercise,
  type Workout,
  type WorkoutExercise,
  type WorkoutSet,
} from "@reptile/shared";
import type { z } from "zod";

export type RowTypes = {
  exercises: Exercise;
  plans: Plan;
  plan_routines: PlanRoutine;
  routines: Routine;
  routine_exercises: RoutineExercise;
  workouts: Workout;
  workout_exercises: WorkoutExercise;
  sets: WorkoutSet;
};
export type TableName = keyof RowTypes;

export type TableSpec = {
  name: TableName;
  /** Column names, in schema order. The only names ever put into SQL. */
  columns: readonly string[];
  /** Validates a full row (with refinements). */
  schema: z.ZodType;
  json: readonly string[];
  bool: readonly string[];
  /** ISO timestamps, normalized to millisecond precision on write. */
  timestamps: readonly string[];
  /** Checked on local insert/update when the value is non-null. */
  parents: readonly { column: string; table: TableName }[];
  /** Soft-deleted along with this row. */
  children: readonly { table: TableName; column: string }[];
};

const columnsOf = (schema: z.ZodObject): readonly string[] =>
  Object.keys(schema.shape);

export const TABLES: Record<TableName, TableSpec> = {
  exercises: {
    name: "exercises",
    columns: columnsOf(ExerciseSchema),
    schema: ExerciseSchema,
    json: ["aliases", "primary_muscles", "secondary_muscles"],
    bool: ["is_custom"],
    timestamps: ["created_at", "updated_at", "deleted_at"],
    parents: [],
    children: [],
  },
  plans: {
    name: "plans",
    columns: columnsOf(PlanSchema),
    schema: PlanSchema,
    json: [],
    bool: [],
    timestamps: ["created_at", "updated_at", "deleted_at"],
    parents: [],
    children: [{ table: "plan_routines", column: "plan_id" }],
  },
  plan_routines: {
    name: "plan_routines",
    columns: columnsOf(PlanRoutineSchema),
    schema: PlanRoutineSchema,
    json: [],
    bool: [],
    timestamps: ["created_at", "updated_at", "deleted_at"],
    parents: [
      { column: "plan_id", table: "plans" },
      { column: "routine_id", table: "routines" },
    ],
    children: [],
  },
  routines: {
    name: "routines",
    columns: columnsOf(RoutineSchema),
    schema: RoutineSchema,
    json: [],
    bool: [],
    timestamps: ["created_at", "updated_at", "deleted_at"],
    parents: [],
    children: [
      { table: "routine_exercises", column: "routine_id" },
      { table: "plan_routines", column: "routine_id" },
    ],
  },
  routine_exercises: {
    name: "routine_exercises",
    columns: columnsOf(RoutineExerciseBaseSchema),
    schema: RoutineExerciseSchema,
    json: [],
    bool: [],
    timestamps: ["created_at", "updated_at", "deleted_at"],
    parents: [
      { column: "routine_id", table: "routines" },
      { column: "exercise_id", table: "exercises" },
    ],
    children: [],
  },
  workouts: {
    name: "workouts",
    columns: columnsOf(WorkoutSchema),
    schema: WorkoutSchema,
    json: [],
    bool: [],
    timestamps: [
      "created_at",
      "updated_at",
      "deleted_at",
      "started_at",
      "ended_at",
    ],
    parents: [{ column: "routine_id", table: "routines" }],
    children: [{ table: "workout_exercises", column: "workout_id" }],
  },
  workout_exercises: {
    name: "workout_exercises",
    columns: columnsOf(WorkoutExerciseSchema),
    schema: WorkoutExerciseSchema,
    json: [],
    bool: [],
    timestamps: ["created_at", "updated_at", "deleted_at"],
    parents: [
      { column: "workout_id", table: "workouts" },
      { column: "exercise_id", table: "exercises" },
    ],
    children: [{ table: "sets", column: "workout_exercise_id" }],
  },
  sets: {
    name: "sets",
    columns: columnsOf(SetSchema),
    schema: SetSchema,
    json: [],
    bool: [],
    timestamps: ["created_at", "updated_at", "deleted_at", "completed_at"],
    parents: [{ column: "workout_exercise_id", table: "workout_exercises" }],
    children: [],
  },
};
