import { canonicalId } from "@reptile/exercise-data";
import { exerciseKindFor } from "../exercises/tracking.ts";
import {
  prSetIds,
  type Exercise,
  type PrSession,
  type WeightUnit,
  type Workout,
  type WorkoutExercise,
  type WorkoutSet,
} from "@reptile/shared";
import type { DbContext } from "../../db/context.ts";
import {
  getExerciseHistory,
  getPreviousPerformance,
  getWorkoutDetail,
} from "../../db/queries.ts";
import { useDbQuery, type DbQueryResult } from "../../db/react/hooks.ts";
import { getRow } from "../../db/repository.ts";
import { getSetting } from "../../db/settings.ts";
import { useState } from "react";

export type LoggedExercise = {
  workoutExercise: WorkoutExercise;
  exercise: Exercise;
  sets: WorkoutSet[];
  /** Done sets from the last finished workout with this exercise. */
  previous: WorkoutSet[];
  /** Unit for new empty sets (the card itself is in `cardUnit`). */
  unit: WeightUnit;
  /** Sets that beat the record standing when they were done (★). */
  prSetIds: ReadonlySet<string>;
};

/** The unit a card is in: its last set's, else the one for new sets. */
export function cardUnit(
  item: Pick<LoggedExercise, "sets" | "unit">,
): WeightUnit {
  return item.sets[item.sets.length - 1]?.weight_unit ?? item.unit;
}

export type LoggedWorkout = { workout: Workout; exercises: LoggedExercise[] };

/**
 * Bumped whenever another workout's history changes (a past workout edited,
 * moved or deleted), so open workouts reload "Last:" and earlier sessions.
 */
let pastHistoryVersion = 0;

/** Call before writing to a workout other than the one being logged live. */
export function markPastHistoryChanged(): void {
  pastHistoryVersion += 1;
}

/**
 * Last time's sets and earlier sessions per exercise for one workout. They
 * come from other workouts, so they're loaded once and kept until this
 * workout's start moves or another workout changes (markPastHistoryChanged).
 */
export type LoadCache = {
  /** The start and history version `previous`/`before` were loaded for. */
  previousFor: string | null;
  previous: Map<string, WorkoutSet[]>;
  /**
   * Sessions before this workout, per exercise, for the ★ (keyed by this
   * workout's start, which edit mode can change). This workout's own sets
   * are added on every load.
   */
  before: Map<string, { startedAt: string; sessions: PrSession[] }>;
};

export function createLoadCache(): LoadCache {
  return { previousFor: null, previous: new Map(), before: new Map() };
}

async function sessionsBefore(
  ctx: DbContext,
  exerciseId: string,
  workout: Workout,
  cache: LoadCache,
): Promise<PrSession[]> {
  const hit = cache.before.get(exerciseId);
  if (hit?.startedAt === workout.started_at) return hit.sessions;
  const start = Date.parse(workout.started_at);
  const sessions = (await getExerciseHistory(ctx, exerciseId)).filter(
    (s) => s.workoutId !== workout.id && Date.parse(s.startedAt) < start,
  );
  cache.before.set(exerciseId, { startedAt: workout.started_at, sessions });
  return sessions;
}

export async function loadLoggedWorkout(
  ctx: DbContext,
  workoutId: string,
  cache: LoadCache = createLoadCache(),
): Promise<LoggedWorkout | null> {
  const detail = await getWorkoutDetail(ctx, workoutId);
  if (detail === null) return null;
  const key = `${detail.workout.started_at}#${String(pastHistoryVersion)}`;
  if (cache.previousFor !== key) {
    cache.previous.clear();
    cache.before.clear();
    cache.previousFor = key;
  }
  const setting = await getSetting(ctx, "weight_unit");
  const fallback: WeightUnit = setting === "lb" ? "lb" : "kg";
  const exercises: LoggedExercise[] = [];
  // Per load: stars depend on this workout's own sets.
  const stars = new Map<string, Set<string>>();
  for (const { workoutExercise, sets } of detail.exercises) {
    // Deleted exercises keep their workout rows: getRow with includeDeleted.
    const exercise = await getRow(
      ctx,
      "exercises",
      workoutExercise.exercise_id,
      {
        includeDeleted: true,
      },
    );
    if (exercise === null) continue;
    let previous = cache.previous.get(exercise.id);
    if (previous === undefined) {
      previous = await getPreviousPerformance(ctx, exercise.id, workoutId);
      cache.previous.set(exercise.id, previous);
    }
    let starred = stars.get(exercise.id);
    if (starred === undefined) {
      // This workout's sets of the exercise, in card then set order.
      const own = detail.exercises
        .filter(
          (e) =>
            canonicalId(e.workoutExercise.exercise_id) ===
            canonicalId(exercise.id),
        )
        .flatMap((e) => e.sets);
      const ownIds = new Set(own.map((x) => x.id));
      const all = prSetIds(
        [
          ...(await sessionsBefore(ctx, exercise.id, detail.workout, cache)),
          {
            workoutId: detail.workout.id,
            startedAt: detail.workout.started_at,
            sets: own,
          },
        ],
        exerciseKindFor(exercise),
      );
      starred = new Set([...all].filter((id) => ownIds.has(id)));
      stars.set(exercise.id, starred);
    }
    exercises.push({
      workoutExercise,
      exercise,
      sets,
      previous,
      unit: exercise.unit_override ?? fallback,
      prSetIds: starred,
    });
  }
  return { workout: detail.workout, exercises };
}

/** The active workout with everything the logging screen shows; refreshes on DB changes. */
export function useWorkoutDetail(
  workoutId: string,
): DbQueryResult<LoggedWorkout | null> {
  // A fresh cache per workout.
  const [cache, setCache] = useState(() => ({
    workoutId,
    cache: createLoadCache(),
  }));
  if (cache.workoutId !== workoutId) {
    setCache({ workoutId, cache: createLoadCache() });
  }
  return useDbQuery(
    (ctx) => loadLoggedWorkout(ctx, workoutId, cache.cache),
    [workoutId, cache],
  );
}
