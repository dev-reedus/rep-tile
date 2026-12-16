import { describe, expect, it } from "vitest";
import { getRow } from "../../db/repository.ts";
import {
  addExercise,
  addWorkout,
  addWorkoutExercise,
  testContext,
} from "../../db/test/helpers.ts";
import {
  cleanNote,
  NOTE_MAX,
  updateExerciseNote,
  updateWorkoutNote,
} from "./notes.ts";

describe("cleanNote", () => {
  it("trims", () => {
    expect(cleanNote("  sore  ")).toBe("sore");
  });
  it("blank is null", () => {
    expect(cleanNote(" \n\t ")).toBeNull();
    expect(cleanNote("")).toBeNull();
  });
  it("cuts to 500", () => {
    expect(NOTE_MAX).toBe(500);
    expect(cleanNote("x".repeat(600))).toHaveLength(500);
  });
  it("keeps inner line breaks", () => {
    expect(cleanNote("a\nb")).toBe("a\nb");
  });
});

describe("note actions", () => {
  it("save the cleaned text on the exercise and the workout; blank clears", async () => {
    const ctx = await testContext();
    const w = await addWorkout(ctx);
    const ex = await addExercise(ctx);
    const we = await addWorkoutExercise(ctx, w.id, ex.id);
    await updateExerciseNote(ctx, we.id, " seat 4 ");
    await updateWorkoutNote(ctx, w.id, "slept badly\n");
    expect((await getRow(ctx, "workout_exercises", we.id))?.notes).toBe(
      "seat 4",
    );
    expect((await getRow(ctx, "workouts", w.id))?.notes).toBe("slept badly");
    await updateExerciseNote(ctx, we.id, "  ");
    await updateWorkoutNote(ctx, w.id, "");
    expect((await getRow(ctx, "workout_exercises", we.id))?.notes).toBeNull();
    expect((await getRow(ctx, "workouts", w.id))?.notes).toBeNull();
  });
});
