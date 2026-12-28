import { isCarry } from "@reptile/exercise-data";
import { distanceMetres } from "@reptile/shared";
import { SEEDS_BY_ID, timedMode } from "@reptile/exercise-data";
import type {
  CsvDiary,
  CsvWorkout,
  CsvSet,
  Exercise,
  WeightUnit,
  Workout,
  WorkoutExercise,
  WorkoutSet,
} from "@reptile/shared";
import type { DbContext } from "../../db/context.ts";
import { getActiveWorkout, listExercises } from "../../db/queries.ts";
import { putRows } from "../../db/repository.ts";
import { withTransaction } from "../../db/transaction.ts";
import { normalizeForSearch, searchTerms } from "../exercises/search.ts";
import { isVisibleExercise } from "../exercises/useExercises.ts";

export type CsvPlan = {
  workouts: CsvWorkout[];
  mapping: Map<string, string>;
  unit: WeightUnit;
  distanceUnit: NonNullable<CsvDiary["distanceUnit"]>;
  timezone: string;
};

export function compatible(id: string, set: CsvSet) {
  switch (timedMode(id)) {
    case "distance_duration":
      return !!set.seconds && !!set.distance;
    case "duration":
      return (
        !set.distance &&
        ((!!set.seconds && !set.reps) ||
          (isCarry(id) && !!set.reps && !set.seconds))
      );
    default:
      return !!set.reps && !set.seconds && !set.distance;
  }
}

async function existingStarts(ctx: DbContext) {
  const rows = await ctx.db.all<{ started_at: string }>(
    "SELECT started_at FROM workouts WHERE deleted_at IS NULL",
  );
  return new Set(rows.map((r) => Date.parse(r.started_at)));
}

export async function previewCsv(ctx: DbContext, diary: CsvDiary) {
  const existing = await existingStarts(ctx);
  const workouts = diary.workouts.filter(
    (w) => !existing.has(Date.parse(w.start)),
  );
  const exercises = (await listExercises(ctx)).filter((e) =>
    isVisibleExercise(e),
  );
  const sets = new Map<string, CsvSet[]>();
  for (const w of workouts)
    for (const ex of w.exercises.values()) {
      const group = sets.get(ex.name) ?? [];
      for (const set of ex.sets) group.push(set);
      sets.set(ex.name, group);
    }
  const terms = new Map<string, Exercise[]>();
  for (const exercise of exercises)
    for (const term of searchTerms(exercise)) {
      const matches = terms.get(term) ?? [];
      matches.push(exercise);
      terms.set(term, matches);
    }
  const matches = new Map<string, string>();
  for (const [name, group] of sets) {
    const key = normalizeForSearch(name);
    // Both exporters commonly use "Bench Press (Barbell)".
    const reordered = key.replace(/^(.+) \(([^()]+)\)$/, "$2 $1");
    const candidates = (terms.get(key) ?? terms.get(reordered) ?? []).filter(
      (e) => group.every((s) => compatible(e.id, s)),
    );
    const [first] = candidates;
    if (first && candidates.length === 1) matches.set(name, first.id);
  }
  return {
    diary,
    workouts,
    exercises,
    sets,
    matches,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
}
export type CsvPreview = Awaited<ReturnType<typeof previewCsv>>;

export function importCsv(ctx: DbContext, plan: CsvPlan) {
  return withTransaction(ctx, async (tx) => {
    if (await getActiveWorkout(tx)) return null;
    const existing = await existingStarts(tx);
    const live = new Set(
      (
        await tx.db.all<{ id: string }>(
          "SELECT id FROM exercises WHERE deleted_at IS NULL",
        )
      ).map((e) => e.id),
    );
    const now = tx.now();
    const base = () => ({
      id: tx.newId(),
      user_id: null,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    });
    const workouts: Workout[] = [],
      cards: WorkoutExercise[] = [],
      sets: WorkoutSet[] = [];
    for (const w of plan.workouts) {
      const time = Date.parse(w.start);
      if (existing.has(time)) continue;
      existing.add(time);
      const workout = {
        ...base(),
        started_at: w.start,
        ended_at: w.end,
        local_date: w.day,
        title: w.title,
        timezone: plan.timezone,
        notes: w.notes.join("\n") || null,
        routine_id: null,
      };
      // Hevy group identifiers are local to the source workout.
      const groups = new Map<string, string>();
      const counts = new Map<string, number>();
      for (const ex of w.exercises.values()) {
        if (ex.group && plan.mapping.get(ex.name) !== "skip")
          counts.set(ex.group, (counts.get(ex.group) ?? 0) + 1);
      }
      for (const [group, count] of counts)
        if (count >= 2) groups.set(group, tx.newId());
      let position = 0;
      for (const ex of w.exercises.values()) {
        const id = plan.mapping.get(ex.name);
        if (id === "skip") continue;
        if (!id || !live.has(id)) throw new Error("Missing CSV exercise");
        const card = {
          ...base(),
          workout_id: workout.id,
          exercise_id: id,
          notes: ex.notes.join("\n") || null,
          position: position++,
          group_id: ex.group ? (groups.get(ex.group) ?? null) : null,
        };
        cards.push(card);
        const assisted = SEEDS_BY_ID.get(id)?.tracking === "assisted_reps";
        for (const [i, set] of ex.sets.entries()) {
          if (!compatible(id, set)) throw new Error("Incompatible CSV set");
          sets.push({
            ...base(),
            workout_exercise_id: card.id,
            position: i,
            set_type: set.type,
            weight_unit: set.unit ?? plan.unit,
            weight_value:
              assisted && set.weight !== null
                ? -Math.abs(set.weight)
                : set.weight,
            reps: set.reps,
            duration_sec: set.seconds,
            distance_m:
              set.distance === null
                ? null
                : distanceMetres(
                    set.distance,
                    set.distanceUnit ?? plan.distanceUnit,
                  ),
            rir: null,
            completed_at: w.end,
          });
        }
      }
      if (position) workouts.push(workout);
    }
    await putRows(tx.db, "workouts", workouts, now);
    await putRows(tx.db, "workout_exercises", cards, now);
    await putRows(tx.db, "sets", sets, now);
    return { workouts: workouts.length, sets: sets.length };
  });
}
