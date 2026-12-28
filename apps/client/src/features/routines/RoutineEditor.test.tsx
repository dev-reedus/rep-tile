// @vitest-environment jsdom
import { CATALOG } from "@reptile/exercise-data";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { DbContext } from "../../db/context.ts";
import { getActiveWorkout, getWorkoutDetail } from "../../db/queries.ts";
import { getRow, listRows } from "../../db/repository.ts";
import { syncCatalog } from "../../db/catalogSync.ts";
import { testContext } from "../../db/test/helpers.ts";
import en from "../../i18n/en.json";
import { pickExercise } from "../../test/pickExercise.ts";
import { initI18n } from "../../i18n/i18n.ts";
import { renderApp } from "../../test/renderApp.tsx";
import { startEmptyWorkout } from "../workout/startWorkout.ts";
import { addRoutineExercises, createRoutine } from "./actions.ts";

beforeAll(async () => {
  await initI18n("en");
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const id = (slug: string) => CATALOG.find((e) => e.slug === slug)?.id as string;
const BENCH = id("barbell-bench-press");
const OHP = id("overhead-press");
const DIPS = id("dip");

async function setup(exercises = [BENCH, OHP, DIPS]) {
  const ctx = await testContext();
  await syncCatalog(ctx);
  const r = await createRoutine(ctx, "Push");
  await addRoutineExercises(ctx, r.id, exercises);
  const app = await renderApp(`/workout/routines/${r.id}`, { ctx });
  await screen.findByRole("heading", { level: 1, name: "Push" });
  return { ...app, ctx, r };
}

/** The editor's card (an open workout surface has cards of its own). */
const row = (name: string) => {
  const found = screen
    .getAllByRole("article", { name })
    .find((a) => a.closest('section[aria-label="Workout"]') === null);
  if (found === undefined) throw new Error(`no editor row ${name}`);
  return found;
};

async function stored(ctx: DbContext, routineId: string) {
  const rows = await listRows(ctx, "routine_exercises", {
    where: { routine_id: routineId },
  });
  const out: string[] = [];
  for (const r of rows) {
    const ex = await getRow(ctx, "exercises", r.exercise_id);
    out.push(
      `${ex?.name ?? "?"} ${String(r.target_sets)}x${String(r.target_reps_min)}`,
    );
  }
  return out;
}

const openMenu = async () => {
  await userEvent.click(
    screen.getByRole("button", { name: "Options for Push" }),
  );
  return screen.findByRole("menu");
};

describe("routine editor", () => {
  it("lists the exercises with their sets and reps", async () => {
    await setup();
    const bench = row("Barbell Bench Press");
    expect(
      within(bench).getByRole("group", { name: en.routines.editor.sets }),
    ).toHaveTextContent("3");
    expect(
      within(bench).getByRole("group", { name: en.routines.editor.reps }),
    ).toHaveTextContent("8");
  });

  it("fast taps on + all count", async () => {
    const { ctx, r } = await setup([BENCH]);
    const bench = row("Barbell Bench Press");
    const up = within(bench).getByRole("button", { name: "Increase sets" });
    // Three taps before the saved value comes back.
    fireEvent.click(up);
    fireEvent.click(up);
    fireEvent.click(up);
    expect(
      within(bench).getByRole("group", { name: en.routines.editor.sets }),
    ).toHaveTextContent("6");
    await waitFor(async () => {
      expect(await stored(ctx, r.id)).toEqual(["Barbell Bench Press 6x8"]);
    });
  });

  it("steppers save at once and stay in bounds", async () => {
    const { ctx, r } = await setup([BENCH]);
    const bench = row("Barbell Bench Press");
    await userEvent.click(
      within(bench).getByRole("button", { name: "Increase sets" }),
    );
    for (let i = 0; i < 9; i++)
      await userEvent.click(
        within(bench).getByRole("button", { name: en.log.repsDown }),
      );
    await waitFor(async () => {
      expect(await stored(ctx, r.id)).toEqual(["Barbell Bench Press 4x1"]);
    });
    expect(
      within(bench).getByRole("group", { name: en.routines.editor.reps }),
    ).toHaveTextContent("1");
  });

  it("adds exercises from the picker at 3 × 8", async () => {
    const { ctx, r } = await setup([BENCH]);
    await userEvent.click(
      screen.getByRole("button", { name: en.log.addExercise }),
    );
    const picker = await screen.findByRole("dialog", {
      name: en.picker.title,
    });
    await pickExercise(picker, "Pull Ups");
    await userEvent.click(
      within(picker).getByRole("button", { name: /^Add \(/ }),
    );
    await screen.findByRole("article", { name: "Pull Ups" });
    expect(await stored(ctx, r.id)).toEqual([
      "Barbell Bench Press 3x8",
      "Pull Ups 3x8",
    ]);
  });

  it("keyboard drag on the handle reorders", async () => {
    const { ctx, r } = await setup();
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
      function (this: HTMLElement) {
        const card = this.closest("article") ?? this.querySelector("article");
        const i =
          card === null
            ? 0
            : [...document.querySelectorAll("article")].indexOf(card);
        return DOMRect.fromRect({ x: 0, y: i * 100, width: 300, height: 90 });
      },
    );
    screen.getByRole("button", { name: "Reorder Barbell Bench Press" }).focus();
    await userEvent.keyboard(" ");
    await userEvent.keyboard("{ArrowDown}");
    await userEvent.keyboard(" ");
    await waitFor(async () => {
      expect(await stored(ctx, r.id)).toEqual([
        "Barbell Overhead Press 3x8",
        "Barbell Bench Press 3x8",
        "Parallel Bar Dips 3x8",
      ]);
    });
  });

  it("remove offers an undo that puts it back", async () => {
    const { ctx, r } = await setup();
    await userEvent.click(
      within(row("Barbell Overhead Press")).getByRole("button", {
        name: "Remove Barbell Overhead Press",
      }),
    );
    await waitFor(() => {
      expect(
        screen.queryByRole("article", { name: "Barbell Overhead Press" }),
      ).toBeNull();
    });
    expect(
      screen.getByText("Barbell Overhead Press removed"),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: en.log.undo }));
    await screen.findByRole("article", { name: "Barbell Overhead Press" });
    expect(await stored(ctx, r.id)).toHaveLength(3);
  });

  it("rename needs a name and updates the heading", async () => {
    const { ctx, r } = await setup();
    const menu = await openMenu();
    await userEvent.click(
      within(menu).getByRole("menuitem", { name: en.routines.rename }),
    );
    const field = await screen.findByRole("textbox", {
      name: en.routines.renameLabel,
    });
    expect(field).toHaveValue("Push");
    await userEvent.clear(field);
    expect(screen.getByRole("button", { name: en.common.save })).toBeDisabled();
    await userEvent.type(field, "Chest day");
    await userEvent.click(screen.getByRole("button", { name: en.common.save }));
    await screen.findByRole("heading", { level: 1, name: "Chest day" });
    expect((await getRow(ctx, "routines", r.id))?.name).toBe("Chest day");
  });

  it("delete asks, returns to the Workout tab and can be undone", async () => {
    const { ctx, r, router } = await setup();
    const menu = await openMenu();
    await userEvent.click(
      within(menu).getByRole("menuitem", { name: en.routines.delete }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Delete Push?" });
    await userEvent.click(
      within(dialog).getByRole("button", { name: en.routines.delete }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/workout");
    });
    expect(await getRow(ctx, "routines", r.id)).toBeNull();
    expect(await screen.findByText("Push deleted")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: en.log.undo }));
    await screen.findByRole("link", { name: /^Push/ });
    expect(await stored(ctx, r.id)).toHaveLength(3);
  });

  it("Start starts the routine; hidden while a workout runs", async () => {
    const { ctx } = await setup();
    await userEvent.click(screen.getByRole("button", { name: "Start Push" }));
    await screen.findByRole("region", { name: en.workout.title });
    expect((await getActiveWorkout(ctx))?.title).toBe("Push");
    expect(screen.queryByRole("button", { name: "Start Push" })).toBeNull();
  });

  it("no Start while another workout runs", async () => {
    const ctx = await testContext();
    await syncCatalog(ctx);
    const r = await createRoutine(ctx, "Push");
    await startEmptyWorkout(ctx, new Date(), "Europe/Rome");
    await renderApp(`/workout/routines/${r.id}`, { ctx });
    await screen.findByRole("heading", { level: 1, name: "Push" });
    expect(screen.queryByRole("button", { name: "Start Push" })).toBeNull();
    expect(screen.getByText(en.routines.editor.empty)).toBeInTheDocument();
  });

  it("an unknown routine shows Routine not found", async () => {
    await renderApp("/workout/routines/nope", { ctx: await testContext() });
    const heading = await screen.findByRole("heading", {
      name: en.routines.notFound,
    });
    const state = heading.closest("section") as HTMLElement;
    expect(
      within(state).getByRole("link", { name: en.nav.workout }),
    ).toHaveAttribute("href", "/workout");
  });

  it("routine edits after start leave the workout alone", async () => {
    const { ctx } = await setup([BENCH]);
    await userEvent.click(screen.getByRole("button", { name: "Start Push" }));
    await screen.findByRole("region", { name: en.workout.title });
    const active = await getActiveWorkout(ctx);
    const before = await getWorkoutDetail(ctx, active?.id ?? "");
    await userEvent.click(
      within(row("Barbell Bench Press")).getByRole("button", {
        name: "Increase sets",
      }),
    );
    const menu = await openMenu();
    await userEvent.click(
      within(menu).getByRole("menuitem", { name: en.routines.rename }),
    );
    const field = await screen.findByRole("textbox", {
      name: en.routines.renameLabel,
    });
    await userEvent.clear(field);
    await userEvent.type(field, "Renamed");
    await userEvent.click(screen.getByRole("button", { name: en.common.save }));
    await screen.findByRole("heading", { level: 1, name: "Renamed" });
    const after = await getWorkoutDetail(ctx, active?.id ?? "");
    expect(after?.workout.title).toBe("Push");
    expect(after?.exercises.map((e) => e.sets.length)).toEqual(
      before?.exercises.map((e) => e.sets.length),
    );
  });
});

it("starts a grouped routine with its member order intact", async () => {
  const { ctx } = await setup([BENCH, OHP]);
  await userEvent.click(
    within(row("Barbell Bench Press")).getByRole("button", {
      name: en.groups.create,
    }),
  );
  const dialog = within(screen.getByRole("dialog", { name: en.groups.create }));
  await userEvent.click(
    dialog.getByRole("checkbox", { name: /Barbell Overhead Press/i }),
  );
  await userEvent.click(dialog.getByRole("button", { name: en.common.save }));
  await screen.findByText("Superset · A2");
  await userEvent.click(screen.getByRole("button", { name: "Start Push" }));
  const workout = await screen.findByRole("region", { name: en.workout.title });
  expect(await within(workout).findByText("Superset · A1")).toBeVisible();
  const rows = await listRows(ctx, "workout_exercises");
  expect(rows[0]?.group_id).toBeTruthy();
  expect(rows[0]?.group_id).toBe(rows[1]?.group_id);
});
