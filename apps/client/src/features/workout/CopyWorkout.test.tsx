// @vitest-environment jsdom
import { SEED_EXERCISES } from "@reptile/exercise-data";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18next from "i18next";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { DbContext } from "../../db/context.ts";
import { getActiveWorkout, getWorkoutDetail } from "../../db/queries.ts";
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
import { createRoutine, deleteRoutine } from "../routines/actions.ts";
import { setsSummary } from "./CopyWorkoutPage.tsx";
import { startEmptyWorkout } from "./startWorkout.ts";

beforeAll(async () => {
  await initI18n("en");
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const id = (slug: string) =>
  SEED_EXERCISES.find((e) => e.slug === slug)?.id as string;
const BENCH = id("barbell-bench-press");
const OHP = id("overhead-press");

async function seeded() {
  const ctx = await testContext();
  await seedExercises(ctx, SEED_EXERCISES);
  return ctx;
}

/** A finished workout on `day` with bench 3×5@80 and OHP 40×8, 45×6. */
async function done(
  ctx: DbContext,
  day: string,
  opts: {
    time?: string;
    title?: string | null;
    routine_id?: string | null;
  } = {},
) {
  const time = opts.time ?? "10:00";
  const w = await addWorkout(ctx, {
    started_at: `${day}T${time}:00.000Z`,
    ended_at: `${day}T${time}:59.000Z`,
    local_date: day,
    timezone: "UTC",
    title: opts.title ?? null,
    routine_id: opts.routine_id ?? null,
  });
  const bench = await addWorkoutExercise(ctx, w.id, BENCH, { position: 0 });
  for (let i = 0; i < 3; i++)
    await addSet(ctx, bench.id, { position: i, weight_value: 80, reps: 5 });
  const ohp = await addWorkoutExercise(ctx, w.id, OHP, { position: 1 });
  await addSet(ctx, ohp.id, { position: 0, weight_value: 40, reps: 8 });
  await addSet(ctx, ohp.id, { position: 1, weight_value: 45, reps: 6 });
  return w;
}

const preview = () =>
  screen.getByRole("region", { name: en.workout.copy.title });

const lines = () =>
  within(preview())
    .getAllByRole("listitem")
    .map((li) => li.textContent);

describe("copy a past workout", () => {
  it("opens on the latest workout's day with its preview", async () => {
    const ctx = await seeded();
    await done(ctx, "2026-11-20");
    await done(ctx, "2026-12-08", { title: "Push" });
    await renderApp("/workout/copy", { ctx });
    const grid = await screen.findByRole("grid");
    expect(grid).toHaveAccessibleName("December 2026");
    const day = await screen.findByRole("button", {
      name: /December 8, 2026, 1 workout/,
    });
    expect(day.closest('[role="gridcell"]')).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await within(preview()).findByRole("heading", { name: "Push" });
    expect(lines()).toEqual([
      "Barbell bench press3 × 5 @ 80 kg",
      "Overhead press2 sets",
    ]);
  });

  it("another day shows its workout", async () => {
    const ctx = await seeded();
    await done(ctx, "2026-12-01", { title: "Legs" });
    await done(ctx, "2026-12-08", { title: "Push" });
    await renderApp("/workout/copy", { ctx });
    await within(
      await screen.findByRole("region", { name: en.workout.copy.title }),
    ).findByRole("heading", { name: "Push" });
    await userEvent.click(
      screen.getByRole("button", { name: /December 1, 2026, 1 workout/ }),
    );
    await within(preview()).findByRole("heading", { name: "Legs" });
  });

  it("a day with two workouts asks which one", async () => {
    const ctx = await seeded();
    await done(ctx, "2026-12-08", { time: "08:00", title: "Push" });
    await done(ctx, "2026-12-08", { time: "18:30", title: "Pull" });
    await renderApp("/workout/copy", { ctx });
    const list = await screen.findByRole("group", {
      name: en.workout.copy.pick,
    });
    expect(
      within(list)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["08:00Push", "18:30Pull"]);
    expect(
      screen.queryByRole("button", { name: en.workout.copy.start }),
    ).toBeNull();
    await userEvent.click(within(list).getByRole("button", { name: /Pull/ }));
    await within(preview()).findByRole("heading", { name: "Pull" });
  });

  it("Start a copy opens a new workout with the done sets", async () => {
    const ctx = await seeded();
    const src = await done(ctx, "2026-12-08", { title: "Push" });
    await renderApp("/workout/copy", { ctx });
    await userEvent.click(
      await screen.findByRole("button", { name: en.workout.copy.start }),
    );
    const surface = await screen.findByRole("region", {
      name: en.workout.title,
    });
    expect(
      within(surface).getByRole("heading", { name: "Push" }),
    ).toBeInTheDocument();
    const active = await getActiveWorkout(ctx);
    expect(active?.id).not.toBe(src.id);
    const detail = await getWorkoutDetail(ctx, active?.id ?? "");
    expect(detail?.exercises.map((e) => e.sets.length)).toEqual([3, 2]);
  });

  it("no workouts yet", async () => {
    await renderApp("/workout/copy", { ctx: await seeded() });
    expect(await screen.findByText(en.workout.copy.none)).toBeInTheDocument();
    expect(screen.queryByRole("grid")).toBeNull();
  });

  it("while a workout runs, no Start a copy", async () => {
    const ctx = await seeded();
    await done(ctx, "2026-12-08", { title: "Push" });
    await startEmptyWorkout(ctx, new Date(), "UTC");
    await renderApp("/workout/copy", { ctx });
    await within(
      await screen.findByRole("region", { name: en.workout.copy.title }),
    ).findByRole("heading", { name: "Push" });
    expect(
      screen.queryByRole("button", { name: en.workout.copy.start }),
    ).toBeNull();
    expect(screen.getByText(en.routines.inProgress)).toBeInTheDocument();
  });
});

describe("copy preview lines", () => {
  it("an exercise with no done sets says it brings one empty set", () => {
    expect(setsSummary([], "weighted", "en", i18next.t)).toBe("1 empty set");
  });

  it("Start a copy never shows while a workout runs, even while loading", async () => {
    const ctx = await seeded();
    await done(ctx, "2026-12-08", { title: "Push" });
    await startEmptyWorkout(ctx, new Date(), "UTC");
    let seen = false;
    const observer = new MutationObserver(() => {
      if (screen.queryByRole("button", { name: en.workout.copy.start }))
        seen = true;
    });
    observer.observe(document.body, { childList: true, subtree: true });
    await renderApp("/workout/copy", { ctx });
    await screen.findByText(en.routines.inProgress);
    observer.disconnect();
    expect(seen).toBe(false);
  });
});

describe("repeat from the summary", () => {
  it("Repeat this workout starts a copy; hidden while a workout runs", async () => {
    const ctx = await seeded();
    const src = await done(ctx, "2026-12-08", { title: "Push" });
    await renderApp(`/history/${src.id}`, { ctx });
    await userEvent.click(
      await screen.findByRole("button", { name: en.history.repeat }),
    );
    await screen.findByRole("region", { name: en.workout.title });
    expect((await getActiveWorkout(ctx))?.title).toBe("Push");
    await waitFor(() => {
      expect(
        screen.queryByRole("button", { name: en.history.repeat }),
      ).toBeNull();
    });
  });

  it("repeat after the routine was deleted", async () => {
    const ctx = await seeded();
    const r = await createRoutine(ctx, "Push");
    const src = await done(ctx, "2026-12-08", {
      title: "Push",
      routine_id: r.id,
    });
    await deleteRoutine(ctx, r.id);
    await renderApp(`/history/${src.id}`, { ctx });
    await userEvent.click(
      await screen.findByRole("button", { name: en.history.repeat }),
    );
    await screen.findByRole("region", { name: en.workout.title });
    const active = await getActiveWorkout(ctx);
    expect(active).toMatchObject({ title: "Push", routine_id: null });
  });
});
