// @vitest-environment jsdom
import { CATALOG } from "@reptile/exercise-data";
import type { SetType } from "@reptile/shared";
import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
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
import { syncCatalog } from "../../db/catalogSync.ts";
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

const BENCH_ID = CATALOG.find((e) => e.slug === "barbell-bench-press")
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
  await syncCatalog(ctx);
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
    await syncCatalog(ctx);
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

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const shows = async (re: RegExp) => {
  await waitFor(() => {
    expect(
      within(screen.getByRole("timer", { name: REST })).getByText(re),
    ).toBeTruthy();
  });
};

describe("the rest bar", () => {
  it("+15 and −15 change this rest", async () => {
    const { ctx } = await activeWith(["working"]);
    await open(ctx);
    await tick(0);
    await findTimer();
    await userEvent.click(button(en.rest.plus));
    await shows(/^3:1[45]$/);
    await userEvent.click(button(en.rest.minus));
    await userEvent.click(button(en.rest.minus));
    await shows(/^2:4[45]$/);
  });

  it("chips: recent lengths, most recent first; a chip restarts at that length", async () => {
    const { ctx } = await activeWith(["working", "warmup"]);
    await open(ctx);
    await tick(0);
    await findTimer();
    await tick(1);
    await shows(/^(1:00|0:59)$/);
    await userEvent.click(button(en.rest.plus));
    const chips = screen
      .getAllByRole("button", { name: /^Rest \d+:\d\d$/ })
      .map((b) => b.getAttribute("aria-label"));
    expect(chips).toEqual(["Rest 1:00", "Rest 3:00"]);
    await userEvent.click(button("Rest 3:00"));
    await shows(/^(3:00|2:59)$/);
  });

  it("Skip removes the bar", async () => {
    const { ctx } = await activeWith(["working"]);
    await open(ctx);
    await tick(0);
    await findTimer();
    await userEvent.click(button(en.rest.skip));
    expect(timer()).toBeNull();
  });

  it("names the exercise resting", async () => {
    const { ctx } = await activeWith(["working"]);
    await open(ctx);
    await tick(0);
    const bar = screen.getByRole("region", { name: en.rest.title });
    expect(within(bar).getByText("Barbell bench press")).toBeTruthy();
  });

  describe("with a controlled clock", () => {
    beforeEach(() => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it("the rest ring depletes with elapsed time", async () => {
      const { ctx } = await activeWith(["warmup"]);
      await open(ctx);
      await tick(0);
      await findTimer();
      const ring = document.querySelector("[data-rest-progress]");
      expect(ring?.getAttribute("stroke-dashoffset")).toBe("0");
      // Sample halfway between second boundaries to allow for the 250 ms clock tick.
      await act(() => vi.advanceTimersByTimeAsync(30_500));
      expect(Number(ring?.getAttribute("stroke-dashoffset"))).toBeCloseTo(
        50,
        0,
      );
    });

    it("'Rest over' is announced, then goes", async () => {
      const { ctx } = await activeWith(["warmup"]);
      await open(ctx);
      await tick(0);
      await findTimer();
      await act(() => vi.advanceTimersByTimeAsync(61_000));
      expect(timer()).toBeNull();
      // Shown, and announced politely (the app has other status regions).
      const overs = screen.getAllByText(en.rest.over);
      expect(overs.some((el) => el.closest('[role="status"]') !== null)).toBe(
        true,
      );
      await act(() => vi.advanceTimersByTimeAsync(10_000));
      expect(screen.queryAllByText(en.rest.over)).toHaveLength(0);
    });

    it("screen readers get the time left in 15-second steps", async () => {
      const { ctx } = await activeWith(["working"]);
      await open(ctx);
      await tick(0);
      const name = async () =>
        (await findTimer()).getAttribute("aria-label") ?? "";
      const first = await name();
      expect(first).toMatch(/^Rest, .*3.* left$/);
      await act(() => vi.advanceTimersByTimeAsync(10_000));
      expect(await name()).toBe(first);
      await act(() => vi.advanceTimersByTimeAsync(10_000));
      expect(await name()).not.toBe(first);
    });

    it("the minimized bar shows the rest left instead of the workout time", async () => {
      const { ctx } = await activeWith(["working"]);
      await open(ctx);
      await tick(0);
      await findTimer();
      await act(() => vi.advanceTimersByTimeAsync(5_000));
      await userEvent.click(button(en.workout.minimize));
      const bar = await screen.findByRole("button", { name: en.workout.open });
      expect(bar.textContent).toMatch(/Rest\s*2:5\d/);
      await act(() => vi.advanceTimersByTimeAsync(180_000));
      await waitFor(() => {
        expect(bar.textContent).not.toMatch(/Rest/);
      });
    });
  });

  it.each([
    [true, false],
    [false, true],
  ])("reduced motion %s: progress animates %s", async (reduced, animates) => {
    const { ctx } = await activeWith(["working"]);
    await renderApp("/workout?workout=open", { ctx, reducedMotion: reduced });
    await tick(0);
    await findTimer();
    const fill = document.querySelector("[data-rest-progress]");
    expect(fill).not.toBeNull();
    expect(fill?.getAttribute("class")?.includes("transition")).toBe(animates);
  });
});
