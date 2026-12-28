import { forNewSet } from "./prefill.ts";
import { exerciseKindFor, setMode } from "../exercises/tracking.ts";
import { timedMode } from "@reptile/exercise-data";
import {
  convertWeight,
  groupRound,
  hasWarmup,
  type WarmupLoad,
  type GroupRound,
  type RoundSet,
  type Exercise,
  type WeightUnit,
  type WorkoutSet,
} from "@reptile/shared";
import type { DbContext } from "../../db/context.ts";
import { NotFoundError } from "../../db/errors.ts";
import { getPreviousPerformance } from "../../db/queries.ts";
import {
  getRow,
  insertRow,
  listRows,
  restoreRow,
  softDeleteRow,
  updateRow,
  type TableName,
} from "../../db/repository.ts";
import { getSetting } from "../../db/settings.ts";
import { withTransaction } from "../../db/transaction.ts";
import { initialSetsFor, nextSetFor, type NewSet } from "./prefill.ts";

/** The exercise's own unit, else the user's setting, else kg. */
export async function currentWeightUnit(
  ctx: DbContext,
  exercise: Pick<Exercise, "unit_override">,
): Promise<WeightUnit> {
  if (exercise.unit_override !== null) return exercise.unit_override;
  const setting = await getSetting(ctx, "weight_unit");
  return setting === "lb" ? "lb" : "kg";
}

async function mustGet<N extends TableName>(
  ctx: DbContext,
  table: N,
  id: string,
) {
  const row = await getRow(ctx, table, id);
  if (row === null) throw new NotFoundError(`${table} ${id} not found`);
  return row;
}

function insertSet(
  ctx: DbContext,
  workoutExerciseId: string,
  position: number,
  s: NewSet,
) {
  return insertRow(ctx, "sets", {
    workout_exercise_id: workoutExerciseId,
    position,
    ...s,
    completed_at: null,
  });
}

/** Appends exercises in the given order, each with sets prefilled from last time. */
export function addExercises(
  ctx: DbContext,
  workoutId: string,
  exerciseIds: readonly string[],
): Promise<void> {
  return withTransaction(ctx, async (tx) => {
    // Deleted rows count too, so an undo can't restore a duplicate position.
    const existing = await listRows(tx, "workout_exercises", {
      where: { workout_id: workoutId },
      includeDeleted: true,
    });
    let position = Math.max(-1, ...existing.map((we) => we.position)) + 1;
    for (const exerciseId of exerciseIds) {
      await insertExercise(tx, workoutId, exerciseId, position++);
    }
  });
}

async function insertExercise(
  tx: DbContext,
  workoutId: string,
  exerciseId: string,
  position: number,
  notes: string | null = null,
  group_id: string | null = null,
) {
  const exercise = await mustGet(tx, "exercises", exerciseId);
  const we = await insertRow(tx, "workout_exercises", {
    workout_id: workoutId,
    exercise_id: exerciseId,
    position,
    notes,
    group_id,
  });
  const previous = await getPreviousPerformance(tx, exerciseId, workoutId);
  const sets = initialSetsFor(previous, await currentWeightUnit(tx, exercise));
  for (const [i, s] of sets.entries())
    await insertSet(tx, we.id, i, forNewSet(exerciseId, s));
}

export function swapExercise(ctx: DbContext, id: string, replacement: string) {
  return withTransaction(ctx, async (tx) => {
    const original = await mustGet(tx, "workout_exercises", id);
    const workout = await mustGet(tx, "workouts", original.workout_id);
    if (workout.ended_at !== null || original.exercise_id === replacement)
      return;
    const cards = await listRows(tx, "workout_exercises", {
      where: { workout_id: workout.id },
    });
    const sets = await listRows(tx, "sets", {
      where: { workout_exercise_id: id },
    });
    const keep = sets.some((set) => set.completed_at !== null);
    if (keep) {
      if (original.group_id)
        await updateRow(tx, "workout_exercises", id, { group_id: null });
      for (const set of sets)
        if (set.completed_at === null) await softDeleteRow(tx, "sets", set.id);
    } else await softDeleteRow(tx, "workout_exercises", id);
    let position = 0;
    for (const card of cards) {
      if (card.id !== id || keep) {
        if (card.position !== position)
          await updateRow(tx, "workout_exercises", card.id, { position });
        position++;
      }
      if (card.id === id)
        await insertExercise(
          tx,
          workout.id,
          replacement,
          position++,
          keep ? null : original.notes,
          original.group_id,
        );
    }
  });
}

/** "+ Set": a copy of the last set (or last time's set at this position). */
export function addSet(
  ctx: DbContext,
  workoutExerciseId: string,
): Promise<WorkoutSet> {
  return withTransaction(ctx, async (tx) => {
    const we = await mustGet(tx, "workout_exercises", workoutExerciseId);
    const exercise = await mustGet(tx, "exercises", we.exercise_id);
    const existing = await listRows(tx, "sets", {
      where: { workout_exercise_id: workoutExerciseId },
    });
    const previous = await getPreviousPerformance(
      tx,
      we.exercise_id,
      we.workout_id,
    );
    const next = nextSetFor(
      previous,
      existing,
      await currentWeightUnit(tx, exercise),
    );
    // Deleted sets count too, so an undo can't restore a duplicate position.
    const all = await listRows(tx, "sets", {
      where: { workout_exercise_id: workoutExerciseId },
      includeDeleted: true,
    });
    const position = Math.max(-1, ...all.map((s) => s.position)) + 1;
    return insertSet(
      tx,
      workoutExerciseId,
      position,
      forNewSet(we.exercise_id, next),
    );
  });
}

export type SetPatch = Partial<
  Pick<
    WorkoutSet,
    | "weight_value"
    | "weight_unit"
    | "reps"
    | "rir"
    | "set_type"
    | "duration_sec"
    | "distance_m"
  >
>;

/** Rules a set's patch must keep: warm-ups carry no RIR; a done set needs all required measurements. */
export function normalizeSetPatch(patch: SetPatch): SetPatch {
  return patch.set_type === "warmup" ? { ...patch, rir: null } : patch;
}

/** Clearing a required measurement also clears completion. */
export function clearsMeasurement(patch: SetPatch): boolean {
  return (["reps", "duration_sec", "distance_m"] as const).some(
    (k) => k in patch && (patch[k] ?? 0) <= 0,
  );
}

/** Edits a set. Warm-ups carry no RIR; removing a measurement un-ticks a done set. */
export function updateSet(
  ctx: DbContext,
  setId: string,
  patch: SetPatch,
): Promise<void> {
  return withTransaction(ctx, async (tx) => {
    const next = normalizeSetPatch(patch);
    if (clearsMeasurement(next)) {
      const set = await mustGet(tx, "sets", setId);
      if (set.completed_at !== null) {
        await updateRow(tx, "sets", setId, { ...next, completed_at: null });
        return;
      }
    }
    await updateRow(tx, "sets", setId, next);
  });
}

export function canComplete(
  set: Pick<WorkoutSet, "reps" | "duration_sec" | "distance_m">,
  mode: ReturnType<typeof timedMode>,
) {
  return mode === null
    ? (set.reps ?? 0) > 0
    : (set.duration_sec ?? 0) > 0 &&
        (mode === "duration" || (set.distance_m ?? 0) > 0);
}
export function setDone(
  ctx: DbContext,
  setId: string,
  done: boolean,
): Promise<GroupRound | null> {
  return withTransaction(ctx, async (tx) => {
    const set = await mustGet(tx, "sets", setId);
    const parent = await mustGet(
      tx,
      "workout_exercises",
      set.workout_exercise_id,
    );
    if (done) {
      const mode = setMode(parent.exercise_id, set);
      if (!canComplete(set, mode))
        throw new RangeError(
          mode
            ? "Missing duration or distance"
            : "A set needs reps to be marked done",
        );
    }
    await updateRow(tx, "sets", setId, {
      completed_at: done ? tx.now() : null,
    });
    if (!parent.group_id) return null;
    // Warm-ups have separate rounds so they never offset working sets.
    // Read the committed order and completion flags in the same transaction.
    // Rapid taps may arrive before the previous React render catches up.
    const sets = await tx.db.all<RoundSet>(
      `SELECT s.id,s.workout_exercise_id,s.completed_at FROM workout_exercises we
     JOIN sets s ON s.workout_exercise_id=we.id
     WHERE we.workout_id=? AND we.group_id=? AND we.deleted_at IS NULL AND s.deleted_at IS NULL
     AND (s.set_type = 'warmup') = ?
     ORDER BY we.position,we.id,s.position,s.id`,
      [parent.workout_id, parent.group_id, set.set_type === "warmup" ? 1 : 0],
    );
    return groupRound(sets, setId);
  });
}

export function deleteSet(ctx: DbContext, setId: string): Promise<void> {
  return softDeleteRow(ctx, "sets", setId);
}

export function removeExercise(
  ctx: DbContext,
  workoutExerciseId: string,
): Promise<void> {
  return softDeleteRow(ctx, "workout_exercises", workoutExerciseId);
}

export function undoDelete(
  ctx: DbContext,
  table: "sets" | "workout_exercises",
  id: string,
): Promise<void> {
  return restoreRow(ctx, table, id);
}

/** Moves one exercise to `toIndex` and renumbers all live exercises 0..n. */
export function moveExercise(
  ctx: DbContext,
  workoutId: string,
  workoutExerciseId: string,
  toIndex: number,
): Promise<void> {
  return withTransaction(ctx, async (tx) => {
    const list = await listRows(tx, "workout_exercises", {
      where: { workout_id: workoutId },
    });
    const from = list.findIndex((we) => we.id === workoutExerciseId);
    if (from === -1)
      throw new NotFoundError(
        `workout_exercises ${workoutExerciseId} not found`,
      );
    const [moved] = list.splice(from, 1);
    if (moved === undefined) return;
    list.splice(Math.max(0, Math.min(toIndex, list.length)), 0, moved);
    for (const [i, we] of list.entries()) {
      if (we.position !== i)
        await updateRow(tx, "workout_exercises", we.id, { position: i });
    }
  });
}

async function liveSetsOf(ctx: DbContext, workoutId: string) {
  const wes = await listRows(ctx, "workout_exercises", {
    where: { workout_id: workoutId },
  });
  const out = [];
  for (const we of wes) {
    out.push({
      we,
      sets: await listRows(ctx, "sets", {
        where: { workout_exercise_id: we.id },
      }),
    });
  }
  return out;
}

/** Live sets in the workout that aren't marked done. */
export async function countNotDone(
  ctx: DbContext,
  workoutId: string,
): Promise<number> {
  const all = await liveSetsOf(ctx, workoutId);
  return all.reduce(
    (n, { sets }) => n + sets.filter((s) => s.completed_at === null).length,
    0,
  );
}

/**
 * Deletes not-done sets and exercises left without done sets. An exercise
 * with a note is kept (only its not-done sets go): the note is what the
 * user wrote about that day.
 */
export function removeNotDone(
  ctx: DbContext,
  workoutId: string,
): Promise<void> {
  return withTransaction(ctx, async (tx) => {
    for (const { we, sets } of await liveSetsOf(tx, workoutId)) {
      const notDone = sets.filter((s) => s.completed_at === null);
      if (notDone.length === sets.length && we.notes === null) {
        await softDeleteRow(tx, "workout_exercises", we.id);
      } else {
        for (const s of notDone) await softDeleteRow(tx, "sets", s.id);
      }
    }
  });
}

/** Wall time can move backwards during a session. Never save a negative duration. */
export function finishWorkout(ctx: DbContext, id: string): Promise<void> {
  return withTransaction(ctx, async (tx) => {
    const workout = await getRow(tx, "workouts", id);
    if (!workout) throw new NotFoundError("Workout not found");
    const now = tx.now();
    await updateRow(tx, "workouts", id, {
      ended_at:
        Date.parse(now) < Date.parse(workout.started_at)
          ? workout.started_at
          : now,
    });
  });
}

/** removeNotDone, then ends the workout, in one transaction. */
export function finishRemovingNotDone(
  ctx: DbContext,
  workoutId: string,
): Promise<void> {
  return withTransaction(ctx, async (tx) => {
    await removeNotDone(tx, workoutId);
    await finishWorkout(tx, workoutId);
  });
}

/** A set's weight before a unit switch, and what the switch wrote, for Undo. */
export type SetWeight = Pick<
  WorkoutSet,
  "id" | "weight_value" | "weight_unit"
> & {
  switched: Pick<WorkoutSet, "weight_value" | "weight_unit">;
};

/**
 * The card's unit menu: every live set of this exercise in this workout
 * converts to `unit` (rounded 0.5 kg / 1 lb); others are untouched. Returns
 * the earlier values of the sets it changed, empty when none did.
 */
export function switchCardUnit(
  ctx: DbContext,
  workoutExerciseId: string,
  unit: WeightUnit,
): Promise<SetWeight[]> {
  return withTransaction(ctx, async (tx) => {
    const sets = await listRows(tx, "sets", {
      where: { workout_exercise_id: workoutExerciseId },
      orderBy: "position",
    });
    const previous: SetWeight[] = [];
    for (const s of sets) {
      if (s.weight_unit === unit) continue;
      const switched = {
        weight_value: convertWeight(s.weight_value, s.weight_unit, unit),
        weight_unit: unit,
      };
      previous.push({
        id: s.id,
        weight_value: s.weight_value,
        weight_unit: s.weight_unit,
        switched,
      });
      await updateRow(tx, "sets", s.id, switched);
    }
    return previous;
  });
}

/**
 * Undo of a unit switch. A set untouched since gets its exact earlier value
 * (no conversion back, which can drift); a set edited or added since is
 * converted back, so the card ends in one unit and no edit is lost.
 */
export function restoreSetWeights(
  ctx: DbContext,
  workoutExerciseId: string,
  previous: readonly SetWeight[],
): Promise<void> {
  const last = previous[previous.length - 1];
  if (last === undefined) return Promise.resolve();
  const back = last.weight_unit;
  const byId = new Map(previous.map((p) => [p.id, p]));
  return withTransaction(ctx, async (tx) => {
    const sets = await listRows(tx, "sets", {
      where: { workout_exercise_id: workoutExerciseId },
    });
    for (const s of sets) {
      const p = byId.get(s.id);
      const untouched =
        p !== undefined &&
        s.weight_unit === p.switched.weight_unit &&
        s.weight_value === p.switched.weight_value;
      if (untouched) {
        await updateRow(tx, "sets", s.id, {
          weight_value: p.weight_value,
          weight_unit: p.weight_unit,
        });
      } else if (s.weight_unit !== back) {
        await updateRow(tx, "sets", s.id, {
          weight_value: convertWeight(s.weight_value, s.weight_unit, back),
          weight_unit: back,
        });
      }
    }
  });
}

/** Merge missing warm-up loads into the leading warm-ups. Preserve all
 * existing row IDs, notes, completion state and relative ordering. */
export function addWarmups(
  ctx: DbContext,
  cardId: string,
  unit: WeightUnit,
  loads: readonly WarmupLoad[],
) {
  return withTransaction(ctx, async (tx) => {
    const card = await mustGet(tx, "workout_exercises", cardId);
    const workout = await mustGet(tx, "workouts", card.workout_id);
    const exercise = await mustGet(tx, "exercises", card.exercise_id);
    if (
      workout.ended_at !== null ||
      timedMode(exercise.id) ||
      exerciseKindFor(exercise) !== "weighted"
    )
      return [];
    const sets = await listRows(tx, "sets", {
      where: { workout_exercise_id: cardId },
    });
    const added: string[] = [];
    for (const { weight, reps } of loads) {
      if (hasWarmup(sets, weight, unit)) continue;
      const before = sets.findIndex(
        (s) =>
          s.set_type !== "warmup" ||
          (convertWeight(s.weight_value, s.weight_unit, unit) ?? 0) > weight,
      );
      const position = before < 0 ? sets.length : before;
      const row = await insertSet(tx, cardId, position, {
        set_type: "warmup",
        weight_value: weight,
        weight_unit: unit,
        reps,
        rir: null,
      });
      sets.splice(position, 0, row);
      added.push(row.id);
    }
    if (added.length)
      for (const [position, set] of sets.entries()) {
        if (set.position !== position)
          await updateRow(tx, "sets", set.id, { position });
      }
    return added;
  });
}

export function undoWarmups(ctx: DbContext, ids: readonly string[]) {
  return withTransaction(ctx, async (tx) => {
    for (const id of ids) {
      const set = await getRow(tx, "sets", id);
      if (set?.set_type === "warmup" && set.completed_at === null)
        await softDeleteRow(tx, "sets", id);
    }
  });
}
