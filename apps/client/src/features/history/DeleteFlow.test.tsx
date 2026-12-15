// @vitest-environment jsdom
import { SEED_EXERCISES } from "@reptile/exercise-data";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { DbContext } from "../../db/context.ts";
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

const BENCH_ID =
  SEED_EXERCISES.find((e) => e.slug === "barbell-bench-press")?.id ?? "";

/** Bench workouts on 1, 3, 5 Nov 2025 with one 5-rep set each. */
async function setup(weights: number[]) {
  const ctx: DbContext = await testContext();
  await seedExercises(ctx, SEED_EXERCISES);
  const ws = [];
  for (const [i, weight] of weights.entries()) {
    const d = String(1 + 2 * i).padStart(2, "0");
    const w = await addWorkout(ctx, {
      started_at: `2025-11-${d}T10:00:00.000Z`,
      ended_at: `2025-11-${d}T11:00:00.000Z`,
      local_date: `2025-11-${d}`,
    });
    const we = await addWorkoutExercise(ctx, w.id, BENCH_ID);
    await addSet(ctx, we.id, { weight_value: weight, reps: 5 });
    ws.push(w);
  }
  return { ctx, ws };
}

const summary = () =>
  screen.findByRole("region", { name: en.history.summary.title });

async function askToDelete() {
  await userEvent.click(
    within(await summary()).getByRole("button", { name: en.history.actions }),
  );
  await userEvent.click(
    await screen.findByRole("menuitem", { name: en.history.delete.action }),
  );
  return screen.findByRole("dialog", { name: en.history.delete.title });
}

describe("deleting a workout", () => {
  it("delete asks first and Cancel keeps the workout", async () => {
    const { ctx, ws } = await setup([100]);
    const w = ws[0];
    if (w === undefined) throw new Error("setup");
    await renderApp(`/history/${w.id}`, { ctx });
    const dialog = await askToDelete();
    expect(dialog.textContent).toContain("1 set");
    await userEvent.click(
      within(dialog).getByRole("button", { name: en.common.cancel }),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(await getRow(ctx, "workouts", w.id)).not.toBeNull();
  });

  it("delete removes it from History", async () => {
    const { ctx, ws } = await setup([100, 105]);
    const w = ws[1];
    if (w === undefined) throw new Error("setup");
    const { router } = await renderApp(`/history/${w.id}`, { ctx });
    const dialog = await askToDelete();
    await userEvent.click(
      within(dialog).getByRole("button", { name: en.history.delete.confirm }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/history");
    });
    const list = await screen.findByRole("list", {
      name: en.history.listLabel,
    });
    await waitFor(() => {
      expect(within(list).getAllByRole("link")).toHaveLength(1);
    });
    expect(await getRow(ctx, "workouts", w.id)).toBeNull();
  });

  it("deleting the record workout gives the next one the PR", async () => {
    const { ctx, ws } = await setup([100, 105, 102.5]);
    const [, b, c] = ws;
    if (b === undefined || c === undefined) throw new Error("setup");
    const { router } = await renderApp(`/history/${c.id}`, { ctx });
    expect(within(await summary()).queryByText(/personal record/)).toBeNull();
    await router.navigate({
      to: "/history/$workoutId",
      params: { workoutId: b.id },
    });
    const dialog = await askToDelete();
    await userEvent.click(
      within(dialog).getByRole("button", { name: en.history.delete.confirm }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/history");
    });
    await router.navigate({
      to: "/history/$workoutId",
      params: { workoutId: c.id },
    });
    expect(
      await within(await summary()).findByText("1 personal record"),
    ).toBeTruthy();
  });
});
