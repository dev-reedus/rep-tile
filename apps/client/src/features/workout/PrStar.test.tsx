// @vitest-environment jsdom
import { SEED_EXERCISES } from "@reptile/exercise-data";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { DbContext } from "../../db/context.ts";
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

const BENCH = "Barbell bench press";
const BENCH_ID =
  SEED_EXERCISES.find((e) => e.slug === "barbell-bench-press")?.id ?? "";

type S = { weight: number; reps: number; type?: "warmup" | "working" };

/** Last time bench 100×5; now an open workout with the given unticked sets. */
async function setup(sets: S[]) {
  const ctx: DbContext = await testContext();
  await seedExercises(ctx, SEED_EXERCISES);
  const old = await addWorkout(ctx, {
    started_at: "2025-12-20T10:00:00.000Z",
    ended_at: "2025-12-20T11:00:00.000Z",
    local_date: "2025-12-20",
  });
  const oldWe = await addWorkoutExercise(ctx, old.id, BENCH_ID);
  await addSet(ctx, oldWe.id, { weight_value: 100, reps: 5 });
  const w = await addWorkout(ctx, {
    started_at: "2026-01-01T00:00:00.000Z",
    ended_at: null,
    local_date: "2026-01-01",
  });
  const we = await addWorkoutExercise(ctx, w.id, BENCH_ID);
  for (const [i, s] of sets.entries())
    await addSet(ctx, we.id, {
      position: i,
      weight_value: s.weight,
      reps: s.reps,
      set_type: s.type ?? "working",
      completed_at: null,
    });
  await renderApp("/workout?workout=open", { ctx });
  const card = await screen.findByRole("article", { name: BENCH });
  return within(card).getAllByRole("group", { name: /^Set / });
}

const tick = async (row: HTMLElement) => {
  await userEvent.click(within(row).getByRole("button", { name: en.log.done }));
};
const starred = (row: HTMLElement) =>
  within(row).queryByText(en.history.pr) !== null;

describe("record star while training", () => {
  it("ticking a record set shows a star", async () => {
    const [row] = await setup([{ weight: 102.5, reps: 5 }]);
    if (row === undefined) throw new Error("setup");
    expect(starred(row)).toBe(false);
    await tick(row);
    await waitFor(() => {
      expect(starred(row)).toBe(true);
    });
    expect(
      within(row).getByRole("button", { name: en.log.done }),
    ).toHaveAccessibleDescription(en.history.pr);
  });

  it("unticking removes it", async () => {
    const [row] = await setup([{ weight: 102.5, reps: 5 }]);
    if (row === undefined) throw new Error("setup");
    await tick(row);
    await waitFor(() => {
      expect(starred(row)).toBe(true);
    });
    await tick(row);
    await waitFor(() => {
      expect(starred(row)).toBe(false);
    });
  });

  it("two rising sets both keep their star", async () => {
    const [a, b] = await setup([
      { weight: 102.5, reps: 5 },
      { weight: 105, reps: 5 },
    ]);
    if (a === undefined || b === undefined) throw new Error("setup");
    await tick(a);
    await tick(b);
    await waitFor(() => {
      expect(starred(b)).toBe(true);
    });
    expect(starred(a)).toBe(true);
  });

  it("warm-ups never get a star", async () => {
    const [row] = await setup([{ weight: 120, reps: 1, type: "warmup" }]);
    if (row === undefined) throw new Error("setup");
    await tick(row);
    await waitFor(() => {
      expect(
        within(row)
          .getByRole("button", { name: en.log.done })
          .getAttribute("aria-pressed"),
      ).toBe("true");
    });
    expect(starred(row)).toBe(false);
  });
});
