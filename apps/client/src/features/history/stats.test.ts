import type {
  Exercise,
  Muscle,
  PrSession,
  Workout,
  WorkoutSet,
} from "@reptile/shared";
import { describe, expect, it } from "vitest";
import { summarizeWorkout, type SummaryExercise } from "./stats.ts";

let n = 0;
const uid = () => {
  n += 1;
  return `00000000-0000-7000-8000-${String(n).padStart(12, "0")}`;
};
const SYNC = {
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
  deleted_at: null,
  user_id: null,
};

function exercise(
  primary: Muscle[],
  secondary: Muscle[] = [],
  equipment: Exercise["equipment"] = "barbell",
): Exercise {
  return {
    ...SYNC,
    id: uid(),
    name: "X",
    aliases: [],
    equipment,
    primary_muscles: primary,
    secondary_muscles: secondary,
    is_custom: true,
    default_rest_sec: 120,
    unit_override: null,
    image_key: null,
    source: "user",
    bar_weight_value: null,
    bar_weight_unit: null,
  };
}

function workout(start: string, end: string | null): Workout {
  return {
    ...SYNC,
    id: uid(),
    started_at: start,
    ended_at: end,
    local_date: start.slice(0, 10),
    timezone: "UTC",
    routine_id: null,
    notes: null,
    title: null,
  };
}

function set(patch: Partial<WorkoutSet> = {}): WorkoutSet {
  return {
    ...SYNC,
    id: uid(),
    workout_exercise_id: uid(),
    position: 0,
    set_type: "working",
    weight_value: 100,
    weight_unit: "kg",
    reps: 5,
    rir: null,
    completed_at: "2026-01-10T10:10:00.000Z",
    ...patch,
  };
}

const W = workout("2026-01-10T10:00:00.000Z", "2026-01-10T10:52:00.000Z");
const session = (w: Workout, sets: WorkoutSet[]): PrSession => ({
  workoutId: w.id,
  startedAt: w.started_at,
  sets,
});

describe("summarizeWorkout", () => {
  it("sets done counts only done working, drop and failure sets", () => {
    const ex = exercise(["chest"]);
    const sets = [
      set({ set_type: "warmup" }),
      set(),
      set({ completed_at: null }),
      set({ set_type: "drop" }),
      set({ reps: 0 }),
    ];
    const s = summarizeWorkout(W, [{ exercise: ex, sets }], new Map());
    expect(s.setsDone).toBe(2);
  });

  it("volume and duration", () => {
    const ex = exercise(["chest"]);
    const s = summarizeWorkout(
      W,
      [{ exercise: ex, sets: [set(), set()] }],
      new Map(),
    );
    expect(s.volumeKg).toBe(1000);
    expect(s.durationMs).toBe(3_120_000);
  });

  it("records merge weight and e1RM on one set", () => {
    const ex = exercise(["chest"]);
    const before = workout(
      "2026-01-05T10:00:00.000Z",
      "2026-01-05T11:00:00.000Z",
    );
    const pr = set({ weight_value: 105 });
    const history = new Map([
      [ex.id, [session(before, [set()]), session(W, [pr])]],
    ]);
    const s = summarizeWorkout(W, [{ exercise: ex, sets: [pr] }], history);
    expect(s.records.map((r) => [r.setId, r.types])).toEqual([
      [pr.id, ["max_weight", "max_e1rm"]],
    ]);
    expect(s.prSetIds).toEqual(new Set([pr.id]));
  });

  it("records only for this workout", () => {
    const ex = exercise(["chest"]);
    const later = workout(
      "2026-01-20T10:00:00.000Z",
      "2026-01-20T11:00:00.000Z",
    );
    const mine = set();
    const history = new Map([
      [
        ex.id,
        [session(W, [mine]), session(later, [set({ weight_value: 110 })])],
      ],
    ]);
    const s = summarizeWorkout(W, [{ exercise: ex, sets: [mine] }], history);
    expect(s.records).toEqual([]);
    expect(s.prSetIds.size).toBe(0);
  });

  it("muscles: primaries first, deduped, secondaries after", () => {
    const bench = exercise(["chest"], ["triceps", "front_delts"]);
    const dips = exercise(["triceps", "chest"], ["front_delts", "lats"]);
    const items: SummaryExercise[] = [
      { exercise: bench, sets: [set()] },
      { exercise: dips, sets: [set()] },
    ];
    const s = summarizeWorkout(W, items, new Map());
    expect(s.muscles).toEqual({
      primary: ["chest", "triceps"],
      secondary: ["front_delts", "lats"],
    });
  });

  it("muscles skip exercises with no counting set", () => {
    const bench = exercise(["chest"]);
    const curl = exercise(["biceps"]);
    const s = summarizeWorkout(
      W,
      [
        { exercise: bench, sets: [set()] },
        { exercise: curl, sets: [set({ completed_at: null })] },
      ],
      new Map(),
    );
    expect(s.muscles).toEqual({ primary: ["chest"], secondary: [] });
  });
});
