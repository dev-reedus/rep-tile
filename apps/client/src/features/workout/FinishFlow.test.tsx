// @vitest-environment jsdom
import { SEED_EXERCISES } from "@reptile/exercise-data";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { DbContext } from "../../db/context.ts";
import { getActiveWorkout } from "../../db/queries.ts";
import { getRow } from "../../db/repository.ts";
import { seedExercises } from "../../db/seed.ts";
import {
  addSet,
  addWorkout,
  addWorkoutExercise,
  testContext,
} from "../../db/test/helpers.ts";
import en from "../../i18n/en.json";
import { initI18n } from "../../i18n/i18n.ts";
import { renderApp } from "../../test/renderApp.tsx";

beforeAll(async () => {
  await initI18n("en");
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const seedId = (slug: string) =>
  SEED_EXERCISES.find((e) => e.slug === slug)?.id ?? "";
const DONE = "2026-01-01T00:10:00.000Z";

/** An active workout: bench with one done and one not-done set; deadlift with one not-done set. */
async function active(opts: { allDone?: boolean; empty?: boolean } = {}) {
  const ctx: DbContext = await testContext();
  await seedExercises(ctx, SEED_EXERCISES);
  const w = await addWorkout(ctx, {
    started_at: "2026-01-01T00:00:00.000Z",
    ended_at: null,
    local_date: "2026-01-01",
  });
  if (opts.empty === true) return { ctx, w };
  const bench = await addWorkoutExercise(
    ctx,
    w.id,
    seedId("barbell-bench-press"),
  );
  const dl = await addWorkoutExercise(ctx, w.id, seedId("barbell-deadlift"), {
    position: 1,
  });
  const benchDone = await addSet(ctx, bench.id, { completed_at: DONE });
  const benchOpen = await addSet(ctx, bench.id, {
    position: 1,
    completed_at: opts.allDone === true ? DONE : null,
  });
  const dlOpen = await addSet(ctx, dl.id, {
    completed_at: opts.allDone === true ? DONE : null,
  });
  return { ctx, w, bench, dl, benchDone, benchOpen, dlOpen };
}

const surface = () => screen.getByRole("region", { name: en.workout.title });
const finish = async () => {
  await userEvent.click(
    await within(surface()).findByRole("button", { name: en.workout.finish }),
  );
};

describe("finishing a workout", () => {
  it("finishes without asking when every set is done", async () => {
    const { ctx, w } = await active({ allDone: true });
    await renderApp("/workout?workout=open", { ctx });
    await finish();
    await waitFor(async () => {
      expect(await getActiveWorkout(ctx)).toBeNull();
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect((await getRow(ctx, "workouts", w.id))?.ended_at).not.toBeNull();
  });

  it("finishes without asking when there are no sets", async () => {
    const { ctx } = await active({ empty: true });
    await renderApp("/workout?workout=open", { ctx });
    await finish();
    await waitFor(async () => {
      expect(await getActiveWorkout(ctx)).toBeNull();
    });
  });

  it("asks when sets aren't done; Go back keeps the workout", async () => {
    const { ctx } = await active();
    await renderApp("/workout?workout=open", { ctx });
    await finish();
    const dialog = await screen.findByRole("dialog", {
      name: en.workout.finishConfirm.title,
    });
    expect(dialog).toHaveTextContent("2 sets aren't marked done.");
    await userEvent.click(
      within(dialog).getByRole("button", {
        name: en.workout.finishConfirm.cancel,
      }),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(await getActiveWorkout(ctx)).not.toBeNull();
    expect(surface()).toBeInTheDocument();
  });

  it("Remove them and finish deletes unticked sets and empty exercises", async () => {
    const { ctx, w, bench, dl, benchDone, benchOpen, dlOpen } = await active();
    await renderApp("/workout?workout=open", { ctx });
    await finish();
    const dialog = await screen.findByRole("dialog", {
      name: en.workout.finishConfirm.title,
    });
    await userEvent.click(
      within(dialog).getByRole("button", {
        name: en.workout.finishConfirm.confirm,
      }),
    );
    await waitFor(async () => {
      expect((await getRow(ctx, "workouts", w.id))?.ended_at).not.toBeNull();
    });
    expect(await getRow(ctx, "sets", benchDone?.id ?? "")).not.toBeNull();
    expect(await getRow(ctx, "sets", benchOpen?.id ?? "")).toBeNull();
    expect(await getRow(ctx, "sets", dlOpen?.id ?? "")).toBeNull();
    expect(
      await getRow(ctx, "workout_exercises", bench?.id ?? ""),
    ).not.toBeNull();
    expect(await getRow(ctx, "workout_exercises", dl?.id ?? "")).toBeNull();
    await waitFor(() => {
      expect(
        screen.queryByRole("region", { name: en.workout.title }),
      ).toBeNull();
    });
  });

  it("uses the singular for one set", async () => {
    const { ctx, bench } = await active({ allDone: true });
    await addSet(ctx, bench?.id ?? "", { position: 5, completed_at: null });
    await renderApp("/workout?workout=open", { ctx });
    await finish();
    const dialog = await screen.findByRole("dialog", {
      name: en.workout.finishConfirm.title,
    });
    expect(dialog).toHaveTextContent("1 set isn't marked done.");
  });
});
