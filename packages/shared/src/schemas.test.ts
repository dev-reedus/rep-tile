import { describe, expect, test } from "vitest";
import {
  ExerciseSchema,
  RoutineExerciseBaseSchema,
  RoutineExerciseSchema,
  SetSchema,
  SettingSchema,
  WorkoutSchema,
} from "./schemas.ts";

const ID = "019b2c3d-4e5f-7a6b-8c7d-9e0f1a2b3c4d";
const ID2 = "019b2c3d-4e5f-7a6b-8c7d-9e0f1a2b3c4e";
const TS = "2026-12-15T10:00:00.000Z";

const sync = {
  id: ID,
  created_at: TS,
  updated_at: TS,
  deleted_at: null,
  user_id: null,
};

const validSet = {
  ...sync,
  workout_exercise_id: ID2,
  position: 0,
  set_type: "working",
  weight_value: 100,
  weight_unit: "kg",
  reps: 5,
  rir: 2,
  completed_at: TS,
};

const validWorkout = {
  ...sync,
  started_at: TS,
  ended_at: TS,
  local_date: "2026-12-15",
  timezone: "Europe/Rome",
  routine_id: null,
  notes: null,
  title: null,
};

const validExercise = {
  ...sync,
  name: "Bench Press",
  aliases: ["Panca piana"],
  equipment: "barbell",
  primary_muscles: ["chest"],
  secondary_muscles: ["triceps", "front_delts"],
  is_custom: false,
  default_rest_sec: 180,
  unit_override: null,
  image_key: null,
  source: "seed",
  bar_weight_value: null,
  bar_weight_unit: null,
};

describe("SetSchema", () => {
  test("accepts a valid set", () => {
    expect(SetSchema.parse(validSet)).toEqual(validSet);
  });

  test("accepts negative weight (assisted) and null weight (bodyweight)", () => {
    expect(
      SetSchema.safeParse({ ...validSet, weight_value: -20 }).success,
    ).toBe(true);
    expect(
      SetSchema.safeParse({ ...validSet, weight_value: null }).success,
    ).toBe(true);
  });

  test.each([
    ["rir: 6", { rir: 6 }],
    ["reps: -1", { reps: -1 }],
    ["reps: 2.5", { reps: 2.5 }],
    ["set_type: amrap", { set_type: "amrap" }],
    ["weight_unit: stone", { weight_unit: "stone" }],
    ["id: abc", { id: "abc" }],
  ])("rejects %s", (_label, patch) => {
    expect(SetSchema.safeParse({ ...validSet, ...patch }).success).toBe(false);
  });

  test("rejects a non-ISO timestamp", () => {
    expect(
      SetSchema.safeParse({ ...validSet, updated_at: "yesterday" }).success,
    ).toBe(false);
  });
});

describe("WorkoutSchema", () => {
  test("rejects an invalid local_date", () => {
    expect(
      WorkoutSchema.safeParse({ ...validWorkout, local_date: "2026-13-01" })
        .success,
    ).toBe(false);
  });

  test("accepts a title or none, rejects an empty one", () => {
    expect(
      WorkoutSchema.safeParse({ ...validWorkout, title: "Push" }).success,
    ).toBe(true);
    expect(
      WorkoutSchema.safeParse({ ...validWorkout, title: null }).success,
    ).toBe(true);
    expect(
      WorkoutSchema.safeParse({ ...validWorkout, title: "" }).success,
    ).toBe(false);
  });

  test("accepts an in-progress workout (ended_at null)", () => {
    expect(
      WorkoutSchema.safeParse({ ...validWorkout, ended_at: null }).success,
    ).toBe(true);
  });
});

describe("ExerciseSchema", () => {
  test("accepts a valid exercise", () => {
    expect(ExerciseSchema.safeParse(validExercise).success).toBe(true);
  });

  test("rejects an unknown muscle", () => {
    expect(
      ExerciseSchema.safeParse({
        ...validExercise,
        primary_muscles: ["unknown"],
      }).success,
    ).toBe(false);
  });
});

describe("RoutineExerciseSchema", () => {
  const valid = {
    ...sync,
    routine_id: ID2,
    exercise_id: ID2,
    position: 0,
    target_sets: 3,
    target_reps_min: 8,
    target_reps_max: 12,
    rest_sec: 90,
    group_id: null,
  };

  test("accepts a valid routine exercise", () => {
    expect(RoutineExerciseSchema.safeParse(valid).success).toBe(true);
  });

  test("the base schema supports omit/partial/pick for derived schemas", () => {
    expect(() => RoutineExerciseBaseSchema.omit({ id: true })).not.toThrow();
    expect(() => RoutineExerciseBaseSchema.partial()).not.toThrow();
    expect(() =>
      RoutineExerciseBaseSchema.pick({ rest_sec: true }),
    ).not.toThrow();
  });

  test("rejects reps min greater than max", () => {
    expect(
      RoutineExerciseSchema.safeParse({
        ...valid,
        target_reps_min: 12,
        target_reps_max: 8,
      }).success,
    ).toBe(false);
  });
});

describe("SettingSchema", () => {
  test("accepts JSON values", () => {
    expect(
      SettingSchema.safeParse({
        ...sync,
        key: "plates",
        value: { kg: [25, 20] },
      }).success,
    ).toBe(true);
  });

  test("rejects an empty key", () => {
    expect(
      SettingSchema.safeParse({ ...sync, key: "", value: 1 }).success,
    ).toBe(false);
  });
});
