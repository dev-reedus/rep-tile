// @vitest-environment jsdom
import { SEED_EXERCISES } from "@reptile/exercise-data";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { DbContext } from "../../db/context.ts";
import { softDeleteRow } from "../../db/repository.ts";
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

const BENCH_ID =
  SEED_EXERCISES.find((e) => e.slug === "barbell-bench-press")?.id ?? "";
const DONE = "2026-01-01T00:10:00.000Z";

/** Last time: bench 100×5. Now: an active workout with bench 102.5×5 done (+ optionally one not-done set). */
async function setup(opts: { notDone?: boolean } = {}) {
  const ctx: DbContext = await testContext();
  await seedExercises(ctx, SEED_EXERCISES);
  const before = await addWorkout(ctx, {
    started_at: "2025-12-20T10:00:00.000Z",
    ended_at: "2025-12-20T11:00:00.000Z",
    local_date: "2025-12-20",
  });
  const beforeWe = await addWorkoutExercise(ctx, before.id, BENCH_ID);
  await addSet(ctx, beforeWe.id, { weight_value: 100, reps: 5 });
  const w = await addWorkout(ctx, {
    started_at: "2026-01-01T00:00:00.000Z",
    ended_at: null,
    local_date: "2026-01-01",
  });
  const we = await addWorkoutExercise(ctx, w.id, BENCH_ID);
  await addSet(ctx, we.id, {
    weight_value: 102.5,
    reps: 5,
    completed_at: DONE,
  });
  if (opts.notDone === true)
    await addSet(ctx, we.id, { position: 1, completed_at: null });
  return { ctx, w, before, beforeWe };
}

const surface = () => screen.getByRole("region", { name: en.workout.title });
const summary = () =>
  screen.findByRole("region", { name: en.history.summary.title });

async function finish() {
  await userEvent.click(
    await within(surface()).findByRole("button", { name: en.workout.finish }),
  );
}

describe("workout summary", () => {
  it("finishing opens the workout's summary", async () => {
    const { ctx, w } = await setup();
    const { router } = await renderApp("/workout?workout=open", { ctx });
    await finish();
    const page = await summary();
    expect(router.state.location.pathname).toBe(`/history/${w.id}`);
    expect(router.state.location.search).toEqual({});
    expect(within(page).getByText(/1 set · 513 kg/)).toBeTruthy();
    expect(within(page).getByText("1 personal record")).toBeTruthy();
    expect(
      within(page).getByText(
        "Barbell bench press · best weight and estimated 1RM: 102.5 kg (was 100 kg)",
      ),
    ).toBeTruthy();
    expect(within(page).getByText("Chest")).toBeTruthy();
    expect(
      within(page).getByRole("img", {
        name: "Works chest; also front delts, triceps",
      }),
    ).toBeTruthy();
    // Secondary muscles are told apart by text, not only by colour.
    expect(
      within(page).getByText(en.history.summary.secondary).parentElement
        ?.textContent,
    ).toMatch(/Also:.*Triceps/);
    // Read from its text once: no aria-label repeating it.
    const set = within(page)
      .getByText(/102\.5×5/)
      .closest("li");
    expect(set?.hasAttribute("aria-label")).toBe(false);
    expect(set?.textContent).toContain(en.history.pr);
  });

  it("a workout whose exercise was deleted still shows its muscles", async () => {
    const { ctx, before } = await setup();
    await softDeleteRow(ctx, "exercises", BENCH_ID);
    await renderApp(`/history/${before.id}`, { ctx });
    const page = await summary();
    // History keeps a deleted exercise, so its muscles still show.
    expect(
      within(page).getByRole("img", {
        name: "Works chest; also front delts, triceps",
      }),
    ).toBeTruthy();
  });

  it("a workout with no exercises left shows no map", async () => {
    const { ctx, before, beforeWe } = await setup();
    await softDeleteRow(ctx, "workout_exercises", beforeWe.id);
    await renderApp(`/history/${before.id}`, { ctx });
    const page = await summary();
    expect(within(page).queryByRole("img")).toBeNull();
  });

  it("Back from the summary after Finish goes to the page under the workout", async () => {
    const { ctx } = await setup();
    const { router } = await renderApp("/workout", { ctx });
    await userEvent.click(
      await screen.findByRole("button", { name: en.workout.resume }),
    );
    await finish();
    await summary();
    router.history.back();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/workout");
    });
    expect(router.state.location.search).toEqual({});
  });

  it("finishing with not-done sets and confirming also opens the summary", async () => {
    const { ctx, w } = await setup({ notDone: true });
    const { router } = await renderApp("/workout?workout=open", { ctx });
    await finish();
    await userEvent.click(
      await screen.findByRole("button", {
        name: en.workout.finishConfirm.confirm,
      }),
    );
    await summary();
    expect(router.state.location.pathname).toBe(`/history/${w.id}`);
  });

  it("a deleted or unknown workout shows Workout not found", async () => {
    const { ctx, before } = await setup();
    await softDeleteRow(ctx, "workouts", before.id);
    await renderApp(`/history/${before.id}`, { ctx });
    expect(await screen.findByText(en.history.notFound.title)).toBeTruthy();
    expect(
      screen.getByRole("link", { name: en.history.notFound.link }),
    ).toBeTruthy();
  });

  it("an in-progress workout shows Workout not found", async () => {
    const { ctx, w } = await setup();
    await renderApp(`/history/${w.id}`, { ctx });
    expect(await screen.findByText(en.history.notFound.title)).toBeTruthy();
  });

  it("an empty finished workout shows No sets logged", async () => {
    const ctx = await testContext();
    const w = await addWorkout(ctx);
    await renderApp(`/history/${w.id}`, { ctx });
    const page = await summary();
    expect(within(page).getByText(en.history.noSets)).toBeTruthy();
  });
});
