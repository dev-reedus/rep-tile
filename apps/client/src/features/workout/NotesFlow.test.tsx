// @vitest-environment jsdom
import { SEED_EXERCISES } from "@reptile/exercise-data";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { DbContext } from "../../db/context.ts";
import { getActiveWorkout } from "../../db/queries.ts";
import { getRow, updateRow } from "../../db/repository.ts";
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
const BENCH_ID = SEED_EXERCISES.find((e) => e.slug === "barbell-bench-press")
  ?.id as string;
const DEADLIFT_ID = SEED_EXERCISES.find((e) => e.slug === "barbell-deadlift")
  ?.id as string;
const DONE = "2026-01-01T00:10:00.000Z";

/** An active workout with bench and one done set. */
async function active(ctx?: DbContext) {
  const c = ctx ?? (await testContext());
  if (ctx === undefined) await seedExercises(c, SEED_EXERCISES);
  const w = await addWorkout(c, {
    started_at: "2026-01-01T00:00:00.000Z",
    ended_at: null,
    local_date: "2026-01-01",
  });
  const we = await addWorkoutExercise(c, w.id, BENCH_ID);
  await addSet(c, we.id, { completed_at: DONE });
  return { ctx: c, w, we };
}

const surface = () => screen.getByRole("region", { name: en.workout.title });
const card = () => within(surface()).getByRole("article", { name: BENCH });
const noteBox = () =>
  within(card()).queryByRole("textbox", { name: `Note for ${BENCH}` });

async function menuEntries() {
  await userEvent.click(
    within(card()).getByRole("button", { name: `Options for ${BENCH}` }),
  );
  const menu = await screen.findByRole("menu");
  return within(menu).getAllByRole("menuitem");
}

async function addNote() {
  const [first] = await menuEntries();
  expect(first).toHaveTextContent(en.log.addNote);
  await userEvent.click(first as HTMLElement);
  const box = noteBox();
  if (box === null) throw new Error("no note field");
  return box;
}

describe("exercise notes in the workout", () => {
  it("Add note opens a focused field; the note saves trimmed", async () => {
    const { ctx, we } = await active();
    await renderApp("/workout?workout=open", { ctx });
    await screen.findByRole("article", { name: BENCH });
    expect(noteBox()).toBeNull();
    const box = await addNote();
    await waitFor(() => {
      expect(document.activeElement).toBe(box);
    });
    await userEvent.type(box, "  seat 4 ");
    await userEvent.tab();
    await waitFor(async () => {
      expect((await getRow(ctx, "workout_exercises", we.id))?.notes).toBe(
        "seat 4",
      );
    });
    const entries = await menuEntries();
    expect(entries.map((e) => e.textContent)).not.toContain(en.log.addNote);
    await userEvent.keyboard("{Escape}");
  });

  it("clearing the note removes it and its field", async () => {
    const { ctx, we } = await active();
    await updateRow(ctx, "workout_exercises", we.id, { notes: "seat 4" });
    await renderApp("/workout?workout=open", { ctx });
    await screen.findByRole("article", { name: BENCH });
    const box = noteBox();
    expect(box).toHaveValue("seat 4");
    await userEvent.clear(box as HTMLElement);
    await userEvent.tab();
    await waitFor(async () => {
      expect((await getRow(ctx, "workout_exercises", we.id))?.notes).toBeNull();
    });
    await waitFor(() => {
      expect(noteBox()).toBeNull();
    });
  });

  it("clearing and pausing keeps the field while you're still in it", async () => {
    const { ctx, we } = await active();
    await updateRow(ctx, "workout_exercises", we.id, { notes: "seat 4" });
    await renderApp("/workout?workout=open", { ctx });
    await screen.findByRole("article", { name: BENCH });
    const box = noteBox() as HTMLElement;
    await userEvent.clear(box);
    await waitFor(async () => {
      expect((await getRow(ctx, "workout_exercises", we.id))?.notes).toBeNull();
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(noteBox()).not.toBeNull();
    expect(document.activeElement).toBe(noteBox());
    await userEvent.type(noteBox() as HTMLElement, "seat 5");
    await userEvent.tab();
    await waitFor(async () => {
      expect((await getRow(ctx, "workout_exercises", we.id))?.notes).toBe(
        "seat 5",
      );
    });
  });

  it("Finish saves a note still being typed before removing sets (no blur, as on iOS)", async () => {
    const { ctx, w } = await active();
    const dl = await addWorkoutExercise(ctx, w.id, DEADLIFT_ID, {
      position: 1,
    });
    await addSet(ctx, dl.id, { completed_at: null });
    await renderApp("/workout?workout=open", { ctx });
    const dlCard = await screen.findByRole("article", { name: "Deadlift" });
    await userEvent.click(
      within(dlCard).getByRole("button", { name: "Options for Deadlift" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: en.log.addNote }),
    );
    const box = within(dlCard).getByRole("textbox", {
      name: "Note for Deadlift",
    });
    fireEvent.change(box, { target: { value: "back tight" } });
    fireEvent.click(
      within(surface()).getByRole("button", { name: en.workout.finish }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: en.workout.finishConfirm.title,
    });
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: en.workout.finishConfirm.confirm,
      }),
    );
    await waitFor(async () => {
      expect(await getActiveWorkout(ctx)).toBeNull();
    });
    await waitFor(async () => {
      expect((await getRow(ctx, "workout_exercises", dl.id))?.notes).toBe(
        "back tight",
      );
    });
  });

  it("Finish right after typing keeps the note", async () => {
    const { ctx, we } = await active();
    await renderApp("/workout?workout=open", { ctx });
    await screen.findByRole("article", { name: BENCH });
    const box = await addNote();
    await userEvent.type(box, "left shoulder");
    await userEvent.click(
      within(surface()).getByRole("button", { name: en.workout.finish }),
    );
    await waitFor(async () => {
      expect(await getActiveWorkout(ctx)).toBeNull();
    });
    expect((await getRow(ctx, "workout_exercises", we.id))?.notes).toBe(
      "left shoulder",
    );
  });

  it("remove + undo keeps the note", async () => {
    const { ctx, we } = await active();
    await updateRow(ctx, "workout_exercises", we.id, { notes: "seat 4" });
    await renderApp("/workout?workout=open", { ctx });
    await screen.findByRole("article", { name: BENCH });
    const entries = await menuEntries();
    const remove = entries.find((e) =>
      e.textContent.includes(en.log.removeExercise),
    );
    await userEvent.click(remove as HTMLElement);
    await userEvent.click(
      await within(surface()).findByRole("button", { name: en.log.undo }),
    );
    await waitFor(() => {
      expect(noteBox()).toHaveValue("seat 4");
    });
  });

  it("a new workout's card shows no earlier note", async () => {
    const ctx = await testContext();
    await seedExercises(ctx, SEED_EXERCISES);
    const old = await addWorkout(ctx, {
      started_at: "2025-12-01T10:00:00.000Z",
      ended_at: "2025-12-01T11:00:00.000Z",
      local_date: "2025-12-01",
    });
    const oldWe = await addWorkoutExercise(ctx, old.id, BENCH_ID, {
      notes: "seat 4",
    });
    await addSet(ctx, oldWe.id, { completed_at: DONE });
    await active(ctx);
    await renderApp("/workout?workout=open", { ctx });
    await screen.findByRole("article", { name: BENCH });
    expect(noteBox()).toBeNull();
    expect(card()).not.toHaveTextContent("seat 4");
  });
});

describe("workout note", () => {
  it("sits above Finish and saves", async () => {
    const { ctx, w } = await active();
    await renderApp("/workout?workout=open", { ctx });
    const box = await within(surface()).findByRole("textbox", {
      name: en.workout.note,
    });
    const finish = within(surface()).getByRole("button", {
      name: en.workout.finish,
    });
    expect(
      box.compareDocumentPosition(finish) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    await userEvent.type(box, "slept badly");
    await userEvent.tab();
    await waitFor(async () => {
      expect((await getRow(ctx, "workouts", w.id))?.notes).toBe("slept badly");
    });
  });
});
