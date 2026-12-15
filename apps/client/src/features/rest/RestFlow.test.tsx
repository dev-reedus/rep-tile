// @vitest-environment jsdom
import { SEED_EXERCISES } from "@reptile/exercise-data";
import type { SetType } from "@reptile/shared";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { DbContext } from "../../db/context.ts";
import { updateRow } from "../../db/repository.ts";
import { seedExercises } from "../../db/seed.ts";
import { setSetting } from "../../db/settings.ts";
import {
  addSet,
  addWorkout,
  addWorkoutExercise,
  testContext,
} from "../../db/test/helpers.ts";
import en from "../../i18n/en.json";
import { initI18n } from "../../i18n/i18n.ts";
import { renderApp } from "../../test/renderApp.tsx";

const BENCH_ID = SEED_EXERCISES.find((e) => e.slug === "barbell-bench-press")
  ?.id as string;

beforeAll(async () => {
  await initI18n("en");
});
beforeEach(() => {
  localStorage.clear();
});
afterEach(() => {
  cleanup();
});

function haptics() {
  return {
    tap: vi.fn(() => Promise.resolve()),
    alert: vi.fn(() => Promise.resolve()),
  };
}

/** An active workout with bench sets of the given types, none ticked. */
async function activeWith(types: SetType[]) {
  const ctx = await testContext();
  await seedExercises(ctx, SEED_EXERCISES);
  const w = await addWorkout(ctx, {
    started_at: new Date(Date.now() - 600_000).toISOString(),
    ended_at: null,
  });
  const we = await addWorkoutExercise(ctx, w.id, BENCH_ID);
  for (const [i, set_type] of types.entries())
    await addSet(ctx, we.id, { position: i, set_type, completed_at: null });
  return { ctx, w };
}

async function open(ctx: DbContext, h = haptics()) {
  const app = await renderApp("/workout?workout=open", { ctx, haptics: h });
  await screen.findByRole("region", { name: en.workout.title });
  return { ...app, h };
}

const doneButtons = async () =>
  screen.findAllByRole("button", { name: en.log.done });
const tick = async (i: number) => {
  const b = (await doneButtons())[i];
  if (b === undefined) throw new Error(`no set ${String(i)}`);
  await userEvent.click(b);
};
// The workout clock is a timer too: the rest timer is the one named "Rest…".
const REST = /^Rest\b/;
const timer = () => screen.queryByRole("timer", { name: REST });
const findTimer = () => screen.findByRole("timer", { name: REST });

describe("ticking a set starts the rest", () => {
  it("a working set rests the exercise's default, with a tap", async () => {
    const { ctx } = await activeWith(["working"]);
    const { h } = await open(ctx);
    await tick(0);
    expect(within(await findTimer()).getByText(/^(3:00|2:59)$/)).toBeTruthy();
    expect(h.tap).toHaveBeenCalledTimes(1);
  });

  it("a warm-up rests a minute", async () => {
    const { ctx } = await activeWith(["warmup"]);
    await open(ctx);
    await tick(0);
    expect(within(await findTimer()).getByText(/^(1:00|0:59)$/)).toBeTruthy();
  });

  it("a drop set starts nothing, and leaves a running rest alone", async () => {
    const { ctx } = await activeWith(["drop", "warmup", "drop"]);
    await open(ctx);
    await tick(0);
    await waitFor(async () => {
      expect((await doneButtons())[0]?.getAttribute("aria-pressed")).toBe(
        "true",
      );
    });
    expect(timer()).toBeNull();
    await tick(1);
    await findTimer();
    await tick(2);
    expect(within(await findTimer()).getByText(/^(1:00|0:59)$/)).toBeTruthy();
  });

  it("an exercise with rest Off starts nothing; warm-ups still rest", async () => {
    const { ctx } = await activeWith(["working", "warmup"]);
    await updateRow(ctx, "exercises", BENCH_ID, { default_rest_sec: 0 });
    await open(ctx);
    await tick(0);
    await waitFor(async () => {
      expect((await doneButtons())[0]?.getAttribute("aria-pressed")).toBe(
        "true",
      );
    });
    expect(timer()).toBeNull();
    await tick(1);
    await findTimer();
  });

  it("untick after a replacing tick leaves no rest", async () => {
    const { ctx } = await activeWith(["working", "warmup"]);
    await open(ctx);
    await tick(0);
    await findTimer();
    await tick(1);
    expect(within(await findTimer()).getByText(/^(1:00|0:59)$/)).toBeTruthy();
    await tick(1);
    await waitFor(() => {
      expect(timer()).toBeNull();
    });
  });

  it("unticking a set that didn't start the rest leaves it running", async () => {
    const { ctx } = await activeWith(["working", "warmup"]);
    await open(ctx);
    await tick(0);
    await tick(1);
    await findTimer();
    await tick(0);
    expect(within(await findTimer()).getByText(/^(1:00|0:59)$/)).toBeTruthy();
  });

  it("vibration off: no tap", async () => {
    const { ctx } = await activeWith(["working"]);
    await setSetting(ctx, "rest_vibration", false);
    const { h } = await open(ctx);
    await tick(0);
    await findTimer();
    expect(h.tap).not.toHaveBeenCalled();
  });

  it("past-workout edits never start a rest", async () => {
    const ctx = await testContext();
    await seedExercises(ctx, SEED_EXERCISES);
    const w = await addWorkout(ctx);
    const we = await addWorkoutExercise(ctx, w.id, BENCH_ID);
    await addSet(ctx, we.id, { completed_at: null });
    const h = haptics();
    await renderApp(`/history/${w.id}`, { ctx, haptics: h });
    await userEvent.click(
      await screen.findByRole("button", { name: en.history.edit.edit }),
    );
    await tick(0);
    await waitFor(async () => {
      expect((await doneButtons())[0]?.getAttribute("aria-pressed")).toBe(
        "true",
      );
    });
    expect(timer()).toBeNull();
    expect(h.tap).not.toHaveBeenCalled();
  });
});
