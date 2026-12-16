// @vitest-environment jsdom
import { SEED_EXERCISES } from "@reptile/exercise-data";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { DbContext } from "../../db/context.ts";
import { getRow, listRows, updateRow } from "../../db/repository.ts";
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

/** Three finished bench workouts on 1, 3, 5 Nov 2025 (Europe/Rome). */
async function setup(weights: [number, number, number] = [100, 100, 100]) {
  const ctx: DbContext = await testContext();
  await seedExercises(ctx, SEED_EXERCISES);
  const ws = [];
  for (const [i, weight] of weights.entries()) {
    const d = String(1 + 2 * i).padStart(2, "0");
    const w = await addWorkout(ctx, {
      started_at: `2025-11-${d}T10:00:00.000Z`,
      ended_at: `2025-11-${d}T11:00:00.000Z`,
      local_date: `2025-11-${d}`,
      timezone: "Europe/Rome",
    });
    const we = await addWorkoutExercise(ctx, w.id, BENCH_ID);
    await addSet(ctx, we.id, { weight_value: weight, reps: 5 });
    ws.push(w);
  }
  const middle = ws[1];
  if (middle === undefined) throw new Error("setup");
  return { ctx, w: middle };
}

const summary = () =>
  screen.findByRole("region", { name: en.history.summary.title });
const editor = () =>
  screen.findByRole("region", { name: en.history.edit.title });

async function openEditor(ctx: DbContext, id: string) {
  await renderApp(`/history/${id}`, { ctx });
  await userEvent.click(
    within(await summary()).getByRole("button", {
      name: en.history.edit.edit,
    }),
  );
  return editor();
}

const doneEditing = async (layer: HTMLElement) => {
  await userEvent.click(
    within(layer).getByRole("button", { name: en.history.edit.done }),
  );
};

describe("editing a past workout", () => {
  it("edit a past workout's reps and the summary updates", async () => {
    const { ctx, w } = await setup();
    const layer = await openEditor(ctx, w.id);
    const card = await within(layer).findByRole("article", { name: BENCH });
    await userEvent.click(
      within(card).getByRole("button", { name: en.log.repsUp }),
    );
    await doneEditing(layer);
    const page = await summary();
    await waitFor(() => {
      expect(within(page).getByText(/1 set · 600 kg/)).toBeTruthy();
    });
    expect(
      screen.queryByRole("region", { name: en.history.edit.title }),
    ).toBeNull();
  });

  it("the unit switch works when editing a past workout", async () => {
    const { ctx, w } = await setup();
    const layer = await openEditor(ctx, w.id);
    const card = await within(layer).findByRole("article", { name: BENCH });
    await userEvent.click(
      within(card).getByRole("button", { name: `Options for ${BENCH}` }),
    );
    await userEvent.click(
      within(screen.getByRole("menu")).getByRole("menuitemradio", {
        name: en.log.unitLb,
      }),
    );
    await waitFor(() => {
      expect(
        within(card).getByRole("button", { name: /^Weight,/ }),
      ).toHaveAccessibleName("Weight, 220 lb");
    });
  });

  it("closing the editor returns focus to Edit", async () => {
    const { ctx, w } = await setup();
    const layer = await openEditor(ctx, w.id);
    await doneEditing(layer);
    await summary();
    await waitFor(() => {
      expect(document.activeElement?.textContent).toBe(en.history.edit.edit);
    });
  });

  it("opening the editor moves focus into it", async () => {
    const { ctx, w } = await setup();
    const layer = await openEditor(ctx, w.id);
    expect(layer.contains(document.activeElement)).toBe(true);
  });

  it("moving the start moves the end", async () => {
    const { ctx, w } = await setup();
    const layer = await openEditor(ctx, w.id);
    // 11:00 in Rome on 3 Nov → 11:00 on 2 Nov.
    fireEvent.change(within(layer).getByLabelText(en.history.edit.start), {
      target: { value: "2025-11-02T11:00" },
    });
    await waitFor(async () => {
      const row = await getRow(ctx, "workouts", w.id);
      expect(row?.started_at).toBe("2025-11-02T10:00:00.000Z");
      expect(row?.ended_at).toBe("2025-11-02T11:00:00.000Z");
      expect(row?.local_date).toBe("2025-11-02");
    });
    expect(
      within(layer).getByLabelText<HTMLInputElement>(en.history.edit.end).value,
    ).toBe("2025-11-02T12:00");
  });

  it("changing only the end keeps the exact start", async () => {
    const { ctx, w } = await setup();
    await updateRow(ctx, "workouts", w.id, {
      started_at: "2025-11-03T10:00:30.000Z",
    });
    const layer = await openEditor(ctx, w.id);
    fireEvent.change(within(layer).getByLabelText(en.history.edit.end), {
      target: { value: "2025-11-03T12:30" },
    });
    await waitFor(async () => {
      expect((await getRow(ctx, "workouts", w.id))?.ended_at).toBe(
        "2025-11-03T11:30:00.000Z",
      );
    });
    expect((await getRow(ctx, "workouts", w.id))?.started_at).toBe(
      "2025-11-03T10:00:30.000Z",
    );
  });

  it("an invalid end shows an error and isn't saved", async () => {
    const { ctx, w } = await setup();
    const layer = await openEditor(ctx, w.id);
    const end = within(layer).getByLabelText(en.history.edit.end);
    fireEvent.change(end, { target: { value: "2025-11-03T10:30" } });
    expect(
      await within(layer).findByText(en.history.edit.errors.endBeforeStart),
    ).toBeTruthy();
    expect(end.getAttribute("aria-invalid")).toBe("true");
    expect((await getRow(ctx, "workouts", w.id))?.ended_at).toBe(
      "2025-11-03T11:00:00.000Z",
    );
  });

  it("Done with a new unticked set asks, then removes it", async () => {
    const { ctx, w } = await setup();
    const layer = await openEditor(ctx, w.id);
    const card = await within(layer).findByRole("article", { name: BENCH });
    await userEvent.click(
      within(card).getByRole("button", { name: en.log.addSet }),
    );
    await waitFor(() => {
      expect(
        within(card).getAllByRole("group", { name: /^Set / }),
      ).toHaveLength(2);
    });
    await doneEditing(layer);
    const dialog = await screen.findByRole("dialog", {
      name: en.history.edit.removeTitle,
    });
    await userEvent.click(
      within(dialog).getByRole("button", {
        name: en.history.edit.removeConfirm,
      }),
    );
    await summary();
    const wes = await listRows(ctx, "workout_exercises", {
      where: { workout_id: w.id },
    });
    const sets = await listRows(ctx, "sets", {
      where: { workout_exercise_id: wes[0]?.id ?? "" },
    });
    expect(sets).toHaveLength(1);
  });

  it("edit mode shows last time from before this workout", async () => {
    const { ctx, w } = await setup([90, 100, 110]);
    const layer = await openEditor(ctx, w.id);
    const card = await within(layer).findByRole("article", { name: BENCH });
    expect(card.textContent).toContain("Last: 90×5");
  });

  it("the Title field saves trimmed; clearing it returns to exercise names", async () => {
    const { ctx, w } = await setup();
    const layer = await openEditor(ctx, w.id);
    const field = within(layer).getByRole("textbox", {
      name: en.history.edit.titleField,
    });
    expect(field).toHaveValue("");
    await userEvent.type(field, "  Push  ");
    await userEvent.tab();
    await waitFor(async () => {
      expect((await getRow(ctx, "workouts", w.id))?.title).toBe("Push");
    });
    await doneEditing(layer);
    expect(
      await screen.findByRole("heading", { level: 1, name: "Push" }),
    ).toBeTruthy();
    await userEvent.click(
      within(await summary()).getByRole("button", {
        name: en.history.edit.edit,
      }),
    );
    const again = await editor();
    const field2 = within(again).getByRole("textbox", {
      name: en.history.edit.titleField,
    });
    expect(field2).toHaveValue("Push");
    await userEvent.clear(field2);
    await userEvent.tab();
    await waitFor(async () => {
      expect((await getRow(ctx, "workouts", w.id))?.title).toBeNull();
    });
  });

  it("the edit heading names a titled workout", async () => {
    const { ctx, w } = await setup();
    await updateRow(ctx, "workouts", w.id, { title: "Push" });
    const layer = await openEditor(ctx, w.id);
    expect(
      within(layer).getByRole("heading", { level: 2, name: "Edit Push" }),
    ).toBeTruthy();
  });

  it("Edit workout changes the workout note and shows exercise notes", async () => {
    const { ctx, w } = await setup();
    const [we] = await listRows(ctx, "workout_exercises", {
      where: { workout_id: w.id },
    });
    await updateRow(ctx, "workout_exercises", we?.id ?? "", {
      notes: "seat 4",
    });
    const layer = await openEditor(ctx, w.id);
    expect(
      await within(layer).findByRole("textbox", {
        name: `Note for ${BENCH}`,
      }),
    ).toHaveValue("seat 4");
    const box = within(layer).getByRole("textbox", { name: en.workout.note });
    await userEvent.type(box, "felt strong");
    await userEvent.tab();
    await waitFor(async () => {
      expect((await getRow(ctx, "workouts", w.id))?.notes).toBe("felt strong");
    });
  });
});
