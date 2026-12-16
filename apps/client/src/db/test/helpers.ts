import { createUuidV7 } from "@reptile/shared";
import { createContext, type DbContext } from "../context.ts";
import { createDriver } from "../driver.ts";
import { migrate } from "../migrations.ts";
import { insertRow, type NewRow, type RowOf } from "../repository.ts";
import { nodeConnection } from "./node-connection.ts";

const BASE_MS = Date.UTC(2026, 0, 1);

/** Fresh in-memory, migrated DB. now() advances 1 s per call. */
export async function testContext(
  opts: { onInvalidRow?: DbContext["onInvalidRow"]; failCommit?: boolean } = {},
): Promise<DbContext> {
  const conn = nodeConnection();
  let failCommit = false;
  const db = createDriver({
    run: (sql, params) =>
      failCommit && sql === "COMMIT"
        ? Promise.reject(new Error("simulated commit failure"))
        : conn.run(sql, params),
    all: (sql, params) => conn.all(sql, params),
  });
  await migrate(db);
  failCommit = opts.failCommit ?? false;
  let tick = 0;
  return createContext(db, {
    now: () => new Date(BASE_MS + 1000 * tick++).toISOString(),
    newId: createUuidV7({ now: () => BASE_MS }),
    ...(opts.onInvalidRow ? { onInvalidRow: opts.onInvalidRow } : {}),
  });
}

export function addExercise(
  ctx: DbContext,
  patch: Partial<NewRow<"exercises">> = {},
): Promise<RowOf<"exercises">> {
  return insertRow(ctx, "exercises", {
    name: "Bench Press",
    aliases: ["Panca piana"],
    equipment: "barbell",
    primary_muscles: ["chest"],
    secondary_muscles: ["triceps"],
    is_custom: false,
    default_rest_sec: 180,
    unit_override: null,
    image_key: null,
    source: "seed",
    bar_weight_value: null,
    bar_weight_unit: null,
    ...patch,
  });
}

export function addWorkout(
  ctx: DbContext,
  patch: Partial<NewRow<"workouts">> = {},
): Promise<RowOf<"workouts">> {
  return insertRow(ctx, "workouts", {
    started_at: "2026-01-10T10:00:00.000Z",
    ended_at: "2026-01-10T11:00:00.000Z",
    local_date: "2026-01-10",
    timezone: "Europe/Rome",
    routine_id: null,
    notes: null,
    title: null,
    ...patch,
  });
}

export function addWorkoutExercise(
  ctx: DbContext,
  workoutId: string,
  exerciseId: string,
  patch: Partial<NewRow<"workout_exercises">> = {},
): Promise<RowOf<"workout_exercises">> {
  return insertRow(ctx, "workout_exercises", {
    workout_id: workoutId,
    exercise_id: exerciseId,
    position: 0,
    notes: null,
    group_id: null,
    ...patch,
  });
}

export function addSet(
  ctx: DbContext,
  workoutExerciseId: string,
  patch: Partial<NewRow<"sets">> = {},
): Promise<RowOf<"sets">> {
  return insertRow(ctx, "sets", {
    workout_exercise_id: workoutExerciseId,
    position: 0,
    set_type: "working",
    weight_value: 100,
    weight_unit: "kg",
    reps: 5,
    rir: null,
    completed_at: "2026-01-10T10:10:00.000Z",
    ...patch,
  });
}
