import { exerciseKindFor } from "../exercises/tracking.ts";
import {
  type Exercise,
  type ExerciseKind,
  type WeightUnit,
} from "@reptile/shared";
import type { DbContext } from "../../db/context.ts";
import { getActiveWorkout, getExerciseHistory } from "../../db/queries.ts";
import { useDbQuery, type DbQueryResult } from "../../db/react/hooks.ts";
import { getRow } from "../../db/repository.ts";
import { weightUnit } from "../history/useWorkoutSummary.ts";
import type { ProgressSession } from "./progressData.ts";

export type ExerciseProgress = {
  exercise: Exercise;
  kind: ExerciseKind;
  /** The exercise's unit override, else the app's weight unit. */
  unit: WeightUnit;
  /** Oldest first; done sets only; the in-progress workout included. */
  sessions: ProgressSession[];
};

/** Null for an unknown id; a deleted exercise still loads (summaries link to it). */
export async function loadExerciseProgress(
  ctx: DbContext,
  exerciseId: string,
): Promise<ExerciseProgress | null> {
  const exercise = await getRow(ctx, "exercises", exerciseId, {
    includeDeleted: true,
  });
  if (exercise === null) return null;
  const history = await getExerciseHistory(ctx, exerciseId);
  const ids = history.map((s) => s.workoutId);
  const dates = new Map<string, string>();
  if (ids.length > 0) {
    const rows = await ctx.db.all<{ id: string; local_date: string }>(
      `SELECT id, local_date FROM workouts WHERE id IN (${ids.map(() => "?").join(", ")})`,
      ids,
    );
    for (const r of rows) dates.set(r.id, r.local_date);
  }
  const activeId = (await getActiveWorkout(ctx))?.id ?? null;
  const sessions = history.flatMap((s): ProgressSession[] => {
    const sets = s.sets.filter((set) => set.completed_at !== null);
    return sets.length === 0
      ? []
      : [
          {
            workoutId: s.workoutId,
            startedAt: s.startedAt,
            localDate: dates.get(s.workoutId) ?? s.startedAt.slice(0, 10),
            inProgress: s.workoutId === activeId,
            sets,
          },
        ];
  });
  return {
    exercise,
    kind: exerciseKindFor(exercise),
    unit: exercise.unit_override ?? (await weightUnit(ctx)),
    sessions,
  };
}

export function useExerciseProgress(
  exerciseId: string,
): DbQueryResult<ExerciseProgress | null> {
  return useDbQuery(
    (ctx) => loadExerciseProgress(ctx, exerciseId),
    [exerciseId],
  );
}
