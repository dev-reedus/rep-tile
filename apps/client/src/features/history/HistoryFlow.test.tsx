// @vitest-environment jsdom
import { CATALOG } from "@reptile/exercise-data";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { DbContext } from "../../db/context.ts";
import { localDate } from "../workout/startWorkout.ts";
import { softDeleteRow, listRows, updateRow } from "../../db/repository.ts";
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
import {
  createRoutine,
  deleteRoutine,
  renameRoutine,
} from "../routines/actions.ts";

beforeAll(async () => {
  await initI18n("en");
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const id = (slug: string) => CATALOG.find((e) => e.slug === slug)?.id ?? "";

async function seeded(): Promise<DbContext> {
  const ctx = await testContext();
  await syncCatalog(ctx);
  return ctx;
}

/** A finished workout on 2025-11-<day> with one 5-rep set per exercise at `weight`. */
async function workout(
  ctx: DbContext,
  day: number,
  slugs: string[],
  weight = 100,
  opts: { ended?: boolean; title?: string; routine_id?: string } = {},
) {
  const d = String(day).padStart(2, "0");
  const w = await addWorkout(ctx, {
    started_at: `2025-11-${d}T10:00:00.000Z`,
    ended_at: opts.ended === false ? null : `2025-11-${d}T11:00:00.000Z`,
    local_date: `2025-11-${d}`,
    title: opts.title ?? null,
    routine_id: opts.routine_id ?? null,
  });
  for (const [i, slug] of slugs.entries()) {
    const we = await addWorkoutExercise(ctx, w.id, id(slug), { position: i });
    await addSet(ctx, we.id, { weight_value: weight, reps: 5 });
  }
  return w;
}

const list = () => screen.findByRole("list", { name: en.history.listLabel });

describe("history list", () => {
  it("lists finished workouts newest first with their stats", async () => {
    const ctx = await seeded();
    await workout(ctx, 1, ["barbell-bench-press"]);
    await workout(ctx, 3, ["barbell-back-squat"]);
    await workout(
      ctx,
      5,
      [
        "barbell-bench-press",
        "barbell-deadlift",
        "romanian-deadlift",
        "barbell-back-squat",
      ],
      105,
    );
    await renderApp("/history", { ctx });
    const links = within(await list()).getAllByRole("link");
    expect(links).toHaveLength(3);
    const newest = links[0];
    if (newest === undefined) throw new Error("no rows");
    expect(newest.textContent).toContain(
      "Barbell bench press, Deadlift, Romanian deadlift +1",
    );
    expect(newest.textContent).toContain("1 h 00 min · 4 sets · 2,100 kg");
    // Bench 105 beats 100; squat 105 beats 100.
    expect(within(newest).getByLabelText("2 personal records")).toBeTruthy();
    expect(links[2]?.textContent).toContain("Barbell bench press");
    expect(links[2]?.textContent).not.toContain("★");
  });

  it("the in-progress workout is not listed", async () => {
    const ctx = await seeded();
    await workout(ctx, 1, ["barbell-bench-press"]);
    await workout(ctx, 2, ["barbell-deadlift"], 100, { ended: false });
    await renderApp("/history", { ctx });
    expect(within(await list()).getAllByRole("link")).toHaveLength(1);
  });

  it("opens a workout's summary", async () => {
    const ctx = await seeded();
    const w = await workout(ctx, 1, ["barbell-bench-press"]);
    const { router } = await renderApp("/history", { ctx });
    await userEvent.click(
      within(await list()).getAllByRole("link")[0] as HTMLElement,
    );
    expect(
      await screen.findByRole("region", { name: en.history.summary.title }),
    ).toBeTruthy();
    expect(router.state.location.pathname).toBe(`/history/${w.id}`);
    const nav = screen.getByRole("navigation", { name: en.nav.label });
    expect(
      within(nav)
        .getByRole("link", { name: en.nav.history })
        .getAttribute("aria-current"),
    ).toBe("page");
  });

  it("shows more after 30", async () => {
    const ctx = await seeded();
    for (let day = 1; day <= 31; day++)
      await workout(ctx, day > 28 ? day - 28 : day, ["barbell-bench-press"]);
    await renderApp("/history", { ctx });
    expect(within(await list()).getAllByRole("link")).toHaveLength(30);
    await userEvent.click(
      screen.getByRole("button", { name: en.history.showMore }),
    );
    expect(await within(await list()).findAllByRole("link")).toHaveLength(31);
    expect(
      screen.queryByRole("button", { name: en.history.showMore }),
    ).toBeNull();
  });

  it("Back from a summary keeps the rows shown with Show more", async () => {
    const ctx = await seeded();
    for (let day = 1; day <= 31; day++)
      await workout(ctx, day > 28 ? day - 28 : day, ["barbell-bench-press"]);
    const { router } = await renderApp("/history", { ctx });
    await within(await list()).findAllByRole("link");
    await userEvent.click(
      screen.getByRole("button", { name: en.history.showMore }),
    );
    const links = await within(await list()).findAllByRole("link");
    expect(links).toHaveLength(31);
    await userEvent.click(links[30] as HTMLElement);
    await screen.findByRole("region", { name: en.history.summary.title });
    router.history.back();
    await waitFor(async () => {
      expect(await within(await list()).findAllByRole("link")).toHaveLength(31);
    });
  });

  it("empty state with no finished workouts", async () => {
    await renderApp("/history", { ctx: await seeded() });
    expect(await screen.findByText(en.history.empty.title)).toBeTruthy();
  });

  it("an empty workout is titled Empty workout", async () => {
    const ctx = await seeded();
    await workout(ctx, 1, []);
    await renderApp("/history", { ctx });
    expect(within(await list()).getByRole("link").textContent).toContain(
      en.history.emptyWorkout,
    );
  });
});

describe("workout titles", () => {
  it("a titled row leads with the title, exercises below; untitled unchanged", async () => {
    const ctx = await seeded();
    await workout(ctx, 1, ["barbell-bench-press"]);
    await workout(ctx, 3, ["barbell-bench-press", "overhead-press"], 100, {
      title: "Push",
    });
    await renderApp("/history", { ctx });
    const [titled, plain] = within(await list()).getAllByRole("link");
    const titledLines = [...(titled?.children ?? [])].map((c) => c.textContent);
    expect(titledLines.slice(1, 3)).toEqual([
      "Push",
      "Barbell bench press, Overhead press",
    ]);
    const plainLines = [...(plain?.children ?? [])].map((c) => c.textContent);
    expect(plainLines[1]).toBe("Barbell bench press");
    expect(plainLines).toHaveLength(3);
  });

  it("the summary heading is the title, with the date below", async () => {
    const ctx = await seeded();
    const w = await workout(ctx, 1, ["barbell-bench-press"], 100, {
      title: "Push",
    });
    await renderApp(`/history/${w.id}`, { ctx });
    expect(
      await screen.findByRole("heading", { level: 1, name: "Push" }),
    ).toBeTruthy();
    expect(
      screen.getByText(/1 November 2025|November 1, 2025|Nov/),
    ).toBeTruthy();
  });

  it("renaming or deleting the routine leaves past titles alone", async () => {
    const ctx = await seeded();
    const r = await createRoutine(ctx, "Push");
    const w = await workout(ctx, 1, ["barbell-bench-press"], 100, {
      title: "Push",
      routine_id: r.id,
    });
    await renameRoutine(ctx, r.id, "Push day");
    await deleteRoutine(ctx, r.id);
    await renderApp(`/history/${w.id}`, { ctx });
    expect(
      await screen.findByRole("heading", { level: 1, name: "Push" }),
    ).toBeTruthy();
  });
});

describe("notes on the summary", () => {
  it("shows the workout note and each exercise's note; line breaks kept", async () => {
    const ctx = await seeded();
    const w = await workout(ctx, 1, [
      "barbell-bench-press",
      "barbell-deadlift",
    ]);
    await updateRow(ctx, "workouts", w.id, {
      notes: "slept badly\ngym crowded",
    });
    const [bench] = await listRows(ctx, "workout_exercises", {
      where: { workout_id: w.id },
    });
    await updateRow(ctx, "workout_exercises", bench?.id ?? "", {
      notes: "seat 4",
    });
    await renderApp(`/history/${w.id}`, { ctx });
    const page = await screen.findByRole("region", {
      name: en.history.summary.title,
    });
    const note = await within(page).findByText(/slept badly/);
    expect(note.textContent).toContain("slept badly\ngym crowded");
    expect(note).toHaveClass("whitespace-pre-line");
    const benchBox = within(page).getByRole("region", {
      name: "Barbell bench press",
    });
    // Introduced as a note for screen readers, like the workout note.
    expect(within(benchBox).getByText(/seat 4/)).toHaveTextContent(
      `${en.history.note}: seat 4`,
    );
    expect(
      within(page).getByRole("region", { name: "Deadlift" }),
    ).not.toHaveTextContent("seat 4");
  });

  it("an exercise with a note but no done sets still shows, with its note", async () => {
    const ctx = await seeded();
    const w = await workout(ctx, 1, ["barbell-bench-press"]);
    await addWorkoutExercise(ctx, w.id, id("barbell-deadlift"), {
      position: 1,
      notes: "skipped, back tight",
    });
    await renderApp(`/history/${w.id}`, { ctx });
    const page = await screen.findByRole("region", {
      name: en.history.summary.title,
    });
    expect(
      await within(page).findByRole("region", { name: "Deadlift" }),
    ).toHaveTextContent("skipped, back tight");
  });
});

describe("from the summary to progress", () => {
  it("an exercise name opens its progress; Back returns", async () => {
    const ctx = await seeded();
    const w = await workout(ctx, 1, ["barbell-bench-press"]);
    const { router } = await renderApp(`/history/${w.id}`, { ctx });
    const page = await screen.findByRole("region", {
      name: en.history.summary.title,
    });
    await userEvent.click(
      within(page).getByRole("link", { name: "Barbell bench press" }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        `/exercises/${id("barbell-bench-press")}`,
      );
    });
    await userEvent.click(
      await screen.findByRole("link", { name: en.common.back }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/history/${w.id}`);
    });
  });
});

it("compares the nearest earlier finished session by routine ID, ignoring titles, deleted and active workouts", async () => {
  const ctx = await seeded();
  const r = await createRoutine(ctx, "Push");
  const opts = { routine_id: r.id };
  const lifts = ["barbell-bench-press"];
  await workout(ctx, 1, lifts, 50, opts);
  const prior = await workout(ctx, 2, lifts, 100, opts);
  await workout(ctx, 3, lifts, 70, { title: "Push" });
  const deleted = await workout(ctx, 4, lifts, 75, opts);
  await softDeleteRow(ctx, "workouts", deleted.id);
  await workout(ctx, 5, lifts, 80, { ...opts, ended: false });
  const current = await workout(ctx, 6, lifts, 110, opts);
  await workout(ctx, 7, lifts, 130, opts);
  await renderApp(`/history/${current.id}`, { ctx });
  const comparison = await screen.findByRole("region", {
    name: en.history.compare.title,
  });
  expect(comparison).toHaveTextContent("500 kg");
  expect(comparison).toHaveTextContent("550 kg");
  expect(comparison).toHaveTextContent("+10%");
  expect(within(comparison).getByRole("link")).toHaveAttribute(
    "href",
    `/history/${prior.id}`,
  );
});

it("shows weekly and monthly muscle sets by saved local date beyond the first history page", async () => {
  const ctx = await seeded();
  const ex = await addExercise(ctx, { is_custom: true });
  const today = localDate(
    new Date(),
    Intl.DateTimeFormat().resolvedOptions().timeZone,
  );
  const w = await addWorkout(ctx, {
    local_date: today,
    started_at: "2020-01-01T10:00:00.000Z",
  });
  const we = await addWorkoutExercise(ctx, w.id, ex.id);
  await addSet(ctx, we.id);
  await addSet(ctx, we.id, { position: 1, set_type: "warmup" });
  await addSet(ctx, we.id, { position: 2, completed_at: null });
  for (let i = 0; i < 31; i++) await addWorkout(ctx, { local_date: today });
  const live = await addWorkout(ctx, { local_date: today, ended_at: null });
  await addSet(ctx, (await addWorkoutExercise(ctx, live.id, ex.id)).id);
  await renderApp("/history", { ctx });
  await userEvent.click(
    await screen.findByRole("button", { name: en.history.muscleSets.title }),
  );
  const dialog = await screen.findByRole("dialog");
  const view = within(dialog);
  expect(await view.findByText(en.muscles.chest)).toBeVisible();
  expect(view.getByText("0.5")).toBeVisible();
  expect(
    view.getByRole("button", { name: en.history.muscleSets.next }),
  ).toBeDisabled();
  await userEvent.click(
    view.getByRole("button", { name: en.history.muscleSets.previous }),
  );
  expect(await view.findByText(en.history.muscleSets.empty)).toBeVisible();
  await userEvent.click(
    view.getByRole("button", { name: en.history.muscleSets.next }),
  );
  await userEvent.click(
    view.getByRole("button", { name: en.history.muscleSets.month }),
  );
  expect(await view.findByText("0.5")).toBeVisible();
});
