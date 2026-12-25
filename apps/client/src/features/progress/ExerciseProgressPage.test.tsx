// @vitest-environment jsdom
import { CATALOG } from "@reptile/exercise-data";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { DbContext } from "../../db/context.ts";
import { notifyDbChanged } from "../../db/react/changes.ts";
import { syncCatalog } from "../../db/catalogSync.ts";
import {
  addExercise,
  addSet,
  addWorkout,
  addWorkoutExercise,
  testContext,
} from "../../db/test/helpers.ts";
import en from "../../i18n/en.json";
import { initI18n } from "../../i18n/i18n.ts";
import { renderApp } from "../../test/renderApp.tsx";
import { setDone } from "../workout/actions.ts";

beforeAll(async () => {
  // Load the lazy chart bundle outside Testing Library’s one-second DOM wait.
  await import("./ProgressChart.tsx");
  await initI18n("en");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const id = (slug: string) => CATALOG.find((e) => e.slug === slug)?.id as string;
const BENCH = id("barbell-bench-press");
const PULLUP = id("pull-up");

async function seeded() {
  const ctx = await testContext();
  await syncCatalog(ctx);
  return ctx;
}

type S = { w: number | null; reps: number; warmup?: boolean };

/** A workout on `day` with done sets of `exerciseId`. */
async function session(
  ctx: DbContext,
  exerciseId: string,
  day: string,
  sets: S[],
  opts: { ended?: boolean; startedAt?: string } = {},
) {
  const w = await addWorkout(ctx, {
    started_at: opts.startedAt ?? `${day}T10:00:00.000Z`,
    ended_at:
      opts.ended === false ? null : (opts.startedAt ?? `${day}T11:00:00.000Z`),
    local_date: day,
  });
  const we = await addWorkoutExercise(ctx, w.id, exerciseId);
  const rows = [];
  for (const [i, s] of sets.entries())
    rows.push(
      await addSet(ctx, we.id, {
        position: i,
        weight_value: s.w,
        reps: s.reps,
        set_type: s.warmup === true ? "warmup" : "working",
        completed_at: `${day}T10:30:00.000Z`,
      }),
    );
  return { w, rows };
}

const records = () => screen.findByRole("region", { name: en.progress.best });
const historyList = () =>
  screen.findByRole("list", { name: en.progress.history });

describe("exercise progress page", () => {
  it("shows the name, current bests and the chart switches", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 16, 12));
    const ctx = await seeded();
    await session(ctx, BENCH, "2026-12-01", [{ w: 100, reps: 5 }]);
    await session(ctx, BENCH, "2026-12-08", [{ w: 105, reps: 5 }]);
    await renderApp(`/exercises/${BENCH}`, { ctx });
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Barbell bench press",
      }),
    ).toBeInTheDocument();
    const card = await records();
    expect(card).toHaveTextContent(`${en.progress.bests.max_e1rm}122.5 kg`);
    expect(card).toHaveTextContent(`${en.progress.bests.max_weight}105 kg × 5`);
    const metric = screen.getByRole("radiogroup", {
      name: en.progress.metricLabel,
    });
    expect(
      within(metric)
        .getAllByRole("radio")
        .map((r) => [
          r.getAttribute("aria-label") ?? r.textContent,
          (r as HTMLInputElement).checked,
        ]),
    ).toEqual([
      [en.progress.metric.e1rm, true],
      [en.progress.metric.topSet, false],
      [en.progress.metric.volume, false],
    ]);
    expect(
      screen.getByRole("radio", { name: en.progress.rangeName["3m"] }),
    ).toBeChecked();
    expect(
      await screen.findByRole("figure", {
        name: /^e1RM, last 3 months: from 116\.67 to 122\.5 kg over 2 workouts$/,
      }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByText(en.progress.byReps));
    const row = screen.getByText("5 reps").closest("div");
    expect(row).toHaveTextContent("105 kg");
    expect(row?.querySelector("time")).toHaveAttribute(
      "datetime",
      "2026-12-08",
    );
    for (const range of ["1m", "6m"] as const) {
      const radio = screen.getByRole("radio", {
        name: en.progress.rangeName[range],
      });
      await userEvent.click(radio);
      expect(radio).toBeChecked();
      expect(screen.getByRole("figure")).toHaveAccessibleName(
        new RegExp(en.progress.rangeName[range]),
      );
    }
  });

  it("shows the exercise's muscles, with or without history", async () => {
    const ctx = await seeded();
    await renderApp(`/exercises/${BENCH}`, { ctx });
    expect(
      await screen.findByRole("img", {
        name: "Works chest; also front delts, triceps",
      }),
    ).toBeTruthy();
  });

  it("shows the library exercise's animation above its muscles", async () => {
    const ctx = await seeded();
    await renderApp(`/exercises/${BENCH}`, { ctx });
    const video = await screen.findByLabelText(
      "Barbell bench press demonstration",
    );
    expect(video.tagName).toBe("VIDEO");
  });

  it("the info button opens the How to sheet", async () => {
    const ctx = await seeded();
    const user = userEvent.setup();
    await renderApp(`/exercises/${BENCH}`, { ctx });
    const open = await screen.findByRole("button", {
      name: "How to do Barbell bench press",
    });
    await user.click(open);
    expect(
      screen.getByRole("dialog", { name: "Barbell bench press" }),
    ).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(open).toHaveFocus();
  });

  it("a custom exercise has no info button (the page already shows all the sheet would)", async () => {
    const ctx = await seeded();
    const ex = await addExercise(ctx, {
      name: "My curl",
      is_custom: true,
      source: "user",
    });
    await renderApp(`/exercises/${ex.id}`, { ctx });
    expect(
      await screen.findByRole("heading", { name: "My curl" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "How to do My curl" }),
    ).toBeNull();
  });

  it("opens on a metric with data; one without says so", async () => {
    const ctx = await seeded();
    await session(ctx, BENCH, "2026-12-01", [{ w: 40, reps: 15 }]);
    await renderApp(`/exercises/${BENCH}`, { ctx });
    expect(
      await screen.findByRole("radio", { name: en.progress.metric.topSet }),
    ).toBeChecked();
    expect(screen.queryByText(en.progress.noData)).toBeNull();
    expect(await records()).not.toHaveTextContent(en.progress.bests.max_e1rm);
    await userEvent.click(
      screen.getByRole("radio", { name: en.progress.metric.e1rm }),
    );
    expect(screen.getByText(en.progress.noData)).toBeInTheDocument();
  });

  it("only warm-ups: no empty bests box", async () => {
    const ctx = await seeded();
    await session(ctx, BENCH, "2026-12-01", [{ w: 40, reps: 5, warmup: true }]);
    await renderApp(`/exercises/${BENCH}`, { ctx });
    expect(await historyList()).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: en.progress.best })).toBeNull();
  });

  it("volume summary rounds both ends alike", async () => {
    const ctx = await seeded();
    await session(ctx, BENCH, "2026-12-01", [{ w: 100.5, reps: 3 }]);
    await session(ctx, BENCH, "2026-12-08", [{ w: 101, reps: 3 }]);
    await renderApp(`/exercises/${BENCH}`, { ctx });
    await userEvent.click(
      await screen.findByRole("radio", { name: en.progress.metric.volume }),
    );
    expect(
      await screen.findByRole("figure", {
        name: /from 302 to 303 kg over 2 workouts$/,
      }),
    ).toBeInTheDocument();
  });

  it("lists beaten records newest first, with what they beat", async () => {
    const ctx = await seeded();
    await session(ctx, BENCH, "2026-12-01", [{ w: 100, reps: 5 }]);
    await session(ctx, BENCH, "2026-12-08", [{ w: 105, reps: 5 }]);
    await session(ctx, BENCH, "2026-12-15", [{ w: 100, reps: 10 }]);
    await renderApp(`/exercises/${BENCH}`, { ctx });
    const list = await screen.findByRole("list", { name: en.progress.records });
    const rows = within(list)
      .getAllByRole("listitem")
      .map((li) => li.textContent);
    expect(rows).toEqual([
      expect.stringMatching(/Dec 15.*estimated 1RM.*133\.33 kg.*122\.5 kg/),
      expect.stringMatching(/Dec 8.*best weight.*105 kg.*100 kg/),
      expect.stringMatching(/Dec 8.*estimated 1RM.*122\.5 kg.*116\.67 kg/),
    ]);
  });

  it("history: newest first, 20 at a time, each opens its summary", async () => {
    const ctx = await seeded();
    const ids: string[] = [];
    for (let d = 1; d <= 25; d++) {
      const day = `2026-11-${String(d).padStart(2, "0")}`;
      ids.push((await session(ctx, BENCH, day, [{ w: 100, reps: 5 }])).w.id);
    }
    const { router } = await renderApp(`/exercises/${BENCH}`, { ctx });
    const list = await historyList();
    expect(within(list).getAllByRole("link")).toHaveLength(20);
    expect(within(list).getAllByRole("link")[0]).toHaveTextContent(
      /Nov 25.*100×5/,
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.progress.showMore }),
    );
    expect(within(await historyList()).getAllByRole("link")).toHaveLength(25);
    await userEvent.click(within(list).getAllByRole("link")[0] as HTMLElement);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/history/${ids[24] ?? ""}`);
    });
  });

  it("follows the live workout", async () => {
    const ctx = await seeded();
    await session(ctx, BENCH, "2026-12-01", [{ w: 100, reps: 5 }]);
    const live = await session(
      ctx,
      BENCH,
      "2026-12-16",
      [{ w: 110, reps: 5 }],
      { ended: false },
    );
    await renderApp(`/exercises/${BENCH}`, { ctx });
    const list = await historyList();
    const first = within(list).getAllByRole("listitem")[0] as HTMLElement;
    expect(first).toHaveTextContent(en.progress.inProgress);
    expect(within(first).queryByRole("link")).toBeNull();
    expect(await records()).toHaveTextContent("110 kg × 5");
    await setDone(ctx, live.rows[0]?.id ?? "", false);
    notifyDbChanged();
    await waitFor(async () => {
      expect(await records()).toHaveTextContent("100 kg × 5");
    });
  });

  it("bodyweight: reps, and added load only once used", async () => {
    const ctx = await seeded();
    await session(ctx, PULLUP, "2026-12-01", [{ w: null, reps: 8 }]);
    await renderApp(`/exercises/${PULLUP}`, { ctx });
    const metric = await screen.findByRole("radiogroup", {
      name: en.progress.metricLabel,
    });
    expect(within(metric).getAllByRole("radio")).toHaveLength(1);
    expect(await records()).toHaveTextContent(`${en.progress.bests.max_reps}8`);
    cleanup();
    await session(ctx, PULLUP, "2026-12-08", [{ w: 10, reps: 5 }]);
    await renderApp(`/exercises/${PULLUP}`, { ctx });
    expect(
      await screen.findByRole("radio", { name: en.progress.metric.addedLoad }),
    ).toBeInTheDocument();
    expect(await records()).toHaveTextContent("+10 kg");
  });

  it("dates follow local_date", async () => {
    const ctx = await seeded();
    // 23:30 in New York on the 8th is the 9th in UTC.
    await session(ctx, BENCH, "2026-12-08", [{ w: 100, reps: 5 }], {
      startedAt: "2026-12-09T04:30:00.000Z",
    });
    await renderApp(`/exercises/${BENCH}`, { ctx });
    const list = await historyList();
    expect(
      within(within(list).getAllByRole("listitem")[0] as HTMLElement).getByText(
        "Dec 8",
      ),
    ).toBeInTheDocument();
  });

  it("no sets yet", async () => {
    await renderApp(`/exercises/${BENCH}`, { ctx: await seeded() });
    expect(await screen.findByText(en.progress.empty)).toBeInTheDocument();
    expect(screen.queryByRole("figure")).toBeNull();
  });

  it("unknown exercise", async () => {
    await renderApp("/exercises/nope", { ctx: await seeded() });
    expect(
      await screen.findByRole("heading", { name: en.progress.notFound }),
    ).toBeInTheDocument();
    expect(
      screen
        .getAllByRole("link", { name: en.nav.exercises })
        .some((l) => l.closest("nav") === null),
    ).toBe(true);
  });

  it("keeps the Exercises tab current", async () => {
    await renderApp(`/exercises/${BENCH}`, { ctx: await seeded() });
    await screen.findByRole("heading", { level: 1 });
    const nav = screen.getByRole("navigation", { name: en.nav.label });
    expect(
      within(nav).getByRole("link", { name: en.nav.exercises }),
    ).toHaveAttribute("aria-current", "page");
  });

  it("the chart can be stepped through from the keyboard", async () => {
    const ctx = await seeded();
    await session(ctx, BENCH, "2026-12-01", [{ w: 100, reps: 5 }]);
    await session(ctx, BENCH, "2026-12-08", [{ w: 105, reps: 5 }]);
    await renderApp(`/exercises/${BENCH}`, { ctx });
    const figure = await screen.findByRole("figure");
    figure.focus();
    await userEvent.keyboard("{ArrowLeft}");
    expect(await screen.findByText("Dec 8 · 1 105×5")).toBeInTheDocument();
  });

  it("Back says Exercises when there is nowhere to go back to", async () => {
    await renderApp(`/exercises/${BENCH}`, { ctx: await seeded() });
    await screen.findByRole("heading", { level: 1 });
    expect(
      screen
        .getAllByRole("link", { name: /Exercises/ })
        .some((l) => l.closest("nav") === null),
    ).toBe(true);
    expect(screen.queryByRole("link", { name: /^‹?\s*Back$/ })).toBeNull();
  });

  it("Back is not marked as the current page", async () => {
    await renderApp(`/exercises/${BENCH}`, { ctx: await seeded() });
    await screen.findByRole("heading", { level: 1 });
    const back = screen
      .getAllByRole("link", { name: /Exercises/ })
      .find((l) => l.closest("nav") === null);
    expect(back).not.toHaveAttribute("aria-current");
  });
});

it("explains recent strength using completed estimates and excludes live and high-rep sessions", async () => {
  const ctx = await seeded();
  for (const day of ["01", "08", "15", "22"])
    await session(ctx, BENCH, "2026-11-" + day, [
      { w: 80, reps: 5 },
      { w: 100, reps: 5 },
    ]);
  await session(ctx, BENCH, "2026-11-23", [{ w: 150, reps: 15 }]);
  await session(ctx, BENCH, "2026-11-24", [{ w: 150, reps: 5 }], {
    ended: false,
  });
  await renderApp(`/exercises/${BENCH}`, { ctx });
  const trend = await screen.findByRole("region", {
    name: en.progress.trend.title,
  });
  expect(trend).toHaveTextContent(en.progress.trend.stalling);
  expect(trend).toHaveTextContent("0% per workout");
  expect(trend).toHaveTextContent("4 workouts (21 days)");
});
