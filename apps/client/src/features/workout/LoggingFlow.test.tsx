// @vitest-environment jsdom
import { CATALOG, loadInstructions } from "@reptile/exercise-data";
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { DbContext } from "../../db/context.ts";
import { getActiveWorkout } from "../../db/queries.ts";
import { listRows } from "../../db/repository.ts";
import { syncCatalog } from "../../db/catalogSync.ts";
import { setSetting } from "../../db/settings.ts";
import {
  addSet,
  addWorkout,
  addWorkoutExercise,
  testContext,
} from "../../db/test/helpers.ts";
import en from "../../i18n/en.json";
import { pickExercise } from "../../test/pickExercise.ts";
import { initI18n } from "../../i18n/i18n.ts";
import { renderApp } from "../../test/renderApp.tsx";

beforeAll(async () => {
  await initI18n("en");
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const seedId = (slug: string) => {
  const e = CATALOG.find((x) => x.slug === slug);
  if (e === undefined) throw new Error(slug);
  return e.id;
};
const BENCH = "Barbell Bench Press";

async function seeded(): Promise<DbContext> {
  const ctx = await testContext();
  await syncCatalog(ctx);
  return ctx;
}

/** A finished workout before the test's active one (ctx.now() starts 2026-01-01). */
async function lastTime(
  ctx: DbContext,
  slug: string,
  sets: {
    weight_value: number | null;
    weight_unit?: "kg" | "lb";
    reps: number;
  }[],
) {
  const w = await addWorkout(ctx, {
    started_at: "2025-12-20T10:00:00.000Z",
    ended_at: "2025-12-20T11:00:00.000Z",
    local_date: "2025-12-20",
  });
  const we = await addWorkoutExercise(ctx, w.id, seedId(slug));
  for (const [i, s] of sets.entries())
    await addSet(ctx, we.id, { position: i, ...s });
}

const surface = () => screen.getByRole("region", { name: en.workout.title });

const routerRef: {
  current: Awaited<ReturnType<typeof renderApp>>["router"] | null;
} = {
  current: null,
};

async function startAndAdd(ctx: DbContext, names: string[]) {
  routerRef.current = (await renderApp("/workout", { ctx })).router;
  await userEvent.click(
    await screen.findByRole("button", { name: en.workout.start }),
  );
  await userEvent.click(
    await within(surface()).findByRole("button", { name: en.log.addExercise }),
  );
  const picker = await screen.findByRole("dialog", { name: en.picker.title });
  for (const n of names) await pickExercise(picker, n);
  await userEvent.click(
    within(picker).getByRole("button", { name: /^Add \(/ }),
  );
  await waitFor(() => {
    expect(screen.queryByRole("dialog", { name: en.picker.title })).toBeNull();
  });
  return Promise.all(
    names.map((n) => within(surface()).findByRole("article", { name: n })),
  );
}

/** The undo toast (dnd-kit adds its own status region for announcements). */
const undoToast = () => {
  const toast = screen
    .getAllByRole("status")
    .find(
      (el) => within(el).queryByRole("button", { name: en.log.undo }) !== null,
    );
  if (toast === undefined) throw new Error("no undo toast");
  return toast;
};
const rows = (card: HTMLElement) =>
  within(card).queryAllByRole("group", { name: /^Set / });
const weightValue = (row: HTMLElement) =>
  within(row).getByRole("button", { name: /^Weight,/ });
const repsValue = (row: HTMLElement) =>
  within(row).getByRole("button", { name: /^Reps,/ });
const done = (row: HTMLElement) =>
  within(row).getByRole("button", { name: en.log.done });

async function storedSets(ctx: DbContext) {
  const w = await getActiveWorkout(ctx);
  const wes = await listRows(ctx, "workout_exercises", {
    where: { workout_id: w?.id ?? "" },
  });
  const out = [];
  for (const we of wes) {
    out.push(
      ...(await listRows(ctx, "sets", {
        where: { workout_exercise_id: we.id },
      })),
    );
  }
  return out;
}

describe("logging sets", () => {
  it("adding an exercise from the picker shows a card with one empty set", async () => {
    const ctx = await seeded();
    const [card] = await startAndAdd(ctx, [BENCH]);
    const [row] = rows(card as HTMLElement);
    expect(weightValue(row as HTMLElement)).toHaveAccessibleName(
      "Weight, empty",
    );
    expect(repsValue(row as HTMLElement)).toHaveAccessibleName("Reps, empty");
    expect(done(row as HTMLElement)).toBeDisabled();
  });

  it("prefills from last time and shows the Last line", async () => {
    const ctx = await seeded();
    await lastTime(ctx, "barbell-bench-press", [
      { weight_value: 100, reps: 5 },
      { weight_value: 100, reps: 5 },
    ]);
    const [card] = await startAndAdd(ctx, [BENCH]);
    const r = rows(card as HTMLElement);
    expect(r).toHaveLength(2);
    expect(weightValue(r[0] as HTMLElement)).toHaveAccessibleName(
      "Weight, 100 kg",
    );
    expect(repsValue(r[0] as HTMLElement)).toHaveAccessibleName("Reps, 5");
    expect(done(r[0] as HTMLElement)).toHaveAttribute("aria-pressed", "false");
    expect(
      within(card as HTMLElement).getByText("Last: 100×5 · 100×5"),
    ).toBeInTheDocument();
  });

  it("prefill keeps lb when the setting is kg", async () => {
    const ctx = await seeded();
    await setSetting(ctx, "weight_unit", "kg");
    await lastTime(ctx, "barbell-bench-press", [
      { weight_value: 100, weight_unit: "lb", reps: 5 },
    ]);
    const [card] = await startAndAdd(ctx, [BENCH]);
    expect(
      weightValue(rows(card as HTMLElement)[0] as HTMLElement),
    ).toHaveAccessibleName("Weight, 100 lb");
    expect((await storedSets(ctx))[0]).toMatchObject({
      weight_value: 100,
      weight_unit: "lb",
    });
  });

  it("one tap marks a prefilled set done, a second tap un-ticks it", async () => {
    const ctx = await seeded();
    await lastTime(ctx, "barbell-bench-press", [
      { weight_value: 100, reps: 5 },
    ]);
    const [card] = await startAndAdd(ctx, [BENCH]);
    const row = rows(card as HTMLElement)[0] as HTMLElement;
    await userEvent.click(done(row));
    expect(done(row)).toHaveAttribute("aria-pressed", "true");
    await waitFor(async () => {
      expect((await storedSets(ctx))[0]?.completed_at).not.toBeNull();
    });
    await userEvent.click(done(row));
    await waitFor(async () => {
      expect((await storedSets(ctx))[0]?.completed_at).toBeNull();
    });
  });

  it("lowering the reps of a done set to 0 un-ticks it", async () => {
    const ctx = await seeded();
    await lastTime(ctx, "barbell-bench-press", [
      { weight_value: 100, reps: 1 },
    ]);
    const [card] = await startAndAdd(ctx, [BENCH]);
    const row = rows(card as HTMLElement)[0] as HTMLElement;
    await userEvent.click(done(row));
    expect(done(row)).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(
      within(row).getByRole("button", { name: en.log.repsDown }),
    );
    expect(done(row)).toHaveAttribute("aria-pressed", "false");
    expect(done(row)).toBeDisabled();
    await waitFor(async () => {
      expect((await storedSets(ctx))[0]).toMatchObject({
        reps: 0,
        completed_at: null,
      });
    });
  });

  it("a value typed just before the screen closes is still saved", async () => {
    const ctx = await seeded();
    const [card] = await startAndAdd(ctx, [BENCH]);
    const row = rows(card as HTMLElement)[0] as HTMLElement;
    await userEvent.click(weightValue(row));
    await userEvent.type(
      within(row).getByRole("textbox", { name: en.log.weight }),
      "105",
    );
    // Close the surface at once (Android Back): no blur, debounce not yet fired.
    act(() => {
      routerRef.current?.history.back();
    });
    await waitFor(() => {
      expect(
        screen.queryByRole("region", { name: en.workout.title }),
      ).toBeNull();
    });
    await waitFor(async () => {
      expect((await storedSets(ctx))[0]?.weight_value).toBe(105);
    });
  });

  it("five fast + taps all count", async () => {
    const ctx = await seeded();
    await lastTime(ctx, "barbell-bench-press", [
      { weight_value: 100, reps: 5 },
    ]);
    const [card] = await startAndAdd(ctx, [BENCH]);
    const row = rows(card as HTMLElement)[0] as HTMLElement;
    const plus = within(row).getByRole("button", { name: en.log.weightUp });
    for (let i = 0; i < 5; i++) fireEvent.click(plus);
    expect(weightValue(row)).toHaveAccessibleName("Weight, 112.5 kg");
    await waitFor(async () => {
      expect((await storedSets(ctx))[0]?.weight_value).toBe(112.5);
    });
    expect(weightValue(row)).toHaveAccessibleName("Weight, 112.5 kg");
  });

  it("a typed value is saved after the debounce, without leaving the field", async () => {
    const ctx = await seeded();
    const [card] = await startAndAdd(ctx, [BENCH]);
    const row = rows(card as HTMLElement)[0] as HTMLElement;
    await userEvent.click(weightValue(row));
    const input = within(row).getByRole("textbox", { name: en.log.weight });
    expect(input).toHaveAttribute("inputmode", "decimal");
    await userEvent.type(input, "32,5");
    expect(input).toHaveFocus();
    await waitFor(
      async () => {
        expect((await storedSets(ctx))[0]?.weight_value).toBe(32.5);
      },
      { timeout: 2000 },
    );
  });

  it("Enter commits a typed value and shows it", async () => {
    const ctx = await seeded();
    const [card] = await startAndAdd(ctx, [BENCH]);
    const row = rows(card as HTMLElement)[0] as HTMLElement;
    await userEvent.click(repsValue(row));
    const input = within(row).getByRole("textbox", { name: en.log.reps });
    expect(input).toHaveAttribute("inputmode", "numeric");
    await userEvent.type(input, "8{Enter}");
    expect(repsValue(row)).toHaveAccessibleName("Reps, 8");
    expect(done(row)).toBeEnabled();
  });

  it("an invalid typed weight is flagged and keeps the old value", async () => {
    const ctx = await seeded();
    await lastTime(ctx, "barbell-bench-press", [
      { weight_value: 100, reps: 5 },
    ]);
    const [card] = await startAndAdd(ctx, [BENCH]);
    const row = rows(card as HTMLElement)[0] as HTMLElement;
    await userEvent.click(weightValue(row));
    const input = within(row).getByRole("textbox", { name: en.log.weight });
    await userEvent.clear(input);
    await userEvent.type(input, "abc");
    expect(input).toHaveAttribute("aria-invalid", "true");
    await userEvent.tab();
    expect(weightValue(row)).toHaveAccessibleName("Weight, 100 kg");
    await new Promise((r) => setTimeout(r, 500));
    expect((await storedSets(ctx))[0]?.weight_value).toBe(100);
  });

  it("Escape cancels typing", async () => {
    const ctx = await seeded();
    await lastTime(ctx, "barbell-bench-press", [
      { weight_value: 100, reps: 5 },
    ]);
    const [card] = await startAndAdd(ctx, [BENCH]);
    const row = rows(card as HTMLElement)[0] as HTMLElement;
    await userEvent.click(weightValue(row));
    const input = within(row).getByRole("textbox", { name: en.log.weight });
    await userEvent.clear(input);
    await userEvent.type(input, "5{Escape}");
    expect(weightValue(row)).toHaveAccessibleName("Weight, 100 kg");
  });

  it("Escape after the debounce saved puts the old value back", async () => {
    const ctx = await seeded();
    await lastTime(ctx, "barbell-bench-press", [
      { weight_value: 100, reps: 5 },
    ]);
    const [card] = await startAndAdd(ctx, [BENCH]);
    const row = rows(card as HTMLElement)[0] as HTMLElement;
    await userEvent.click(weightValue(row));
    const input = within(row).getByRole("textbox", { name: en.log.weight });
    await userEvent.clear(input);
    await userEvent.type(input, "5");
    await waitFor(
      async () => {
        expect((await storedSets(ctx))[0]?.weight_value).toBe(5);
      },
      { timeout: 2000 },
    );
    await userEvent.keyboard("{Escape}");
    expect(weightValue(row)).toHaveAccessibleName("Weight, 100 kg");
    await waitFor(async () => {
      expect((await storedSets(ctx))[0]?.weight_value).toBe(100);
    });
  });

  it("after deleting a set from its menu, focus goes to the card's + Set", async () => {
    const ctx = await seeded();
    await lastTime(ctx, "barbell-bench-press", [{ weight_value: 80, reps: 8 }]);
    const [card] = await startAndAdd(ctx, [BENCH]);
    await userEvent.click(
      within(card as HTMLElement).getByRole("button", {
        name: "Set 1 options",
      }),
    );
    await userEvent.click(
      screen.getByRole("menuitem", { name: en.log.deleteSet }),
    );
    await waitFor(() => {
      expect(rows(card as HTMLElement)).toHaveLength(0);
    });
    expect(
      within(card as HTMLElement).getByRole("button", { name: en.log.addSet }),
    ).toHaveFocus();
  });

  it("the card menu opens How to", async () => {
    const ctx = await seeded();
    await startAndAdd(ctx, [BENCH]);
    await userEvent.click(
      within(surface()).getByRole("button", { name: `Options for ${BENCH}` }),
    );
    await userEvent.click(
      screen.getByRole("menuitem", { name: en.howTo.menu }),
    );
    const sheet = screen.getByRole("dialog", { name: BENCH });
    const step =
      (await loadInstructions("en"))[seedId("barbell-bench-press")]?.[0] ?? "";
    expect(await within(sheet).findByText(step)).toBeInTheDocument();
    await userEvent.click(
      within(sheet).getByRole("button", { name: en.howTo.close }),
    );
    expect(screen.queryByRole("dialog", { name: BENCH })).toBeNull();
    expect(within(surface()).getByRole("article")).toBeInTheDocument();
    expect(
      within(surface()).getByRole("button", { name: `Options for ${BENCH}` }),
    ).toHaveFocus();
  });

  it("after removing an exercise, focus goes to Add exercise", async () => {
    const ctx = await seeded();
    await startAndAdd(ctx, [BENCH]);
    await userEvent.click(
      within(surface()).getByRole("button", { name: `Options for ${BENCH}` }),
    );
    await userEvent.click(
      screen.getByRole("menuitem", { name: en.log.removeExercise }),
    );
    await waitFor(() => {
      expect(within(surface()).queryByRole("article")).toBeNull();
    });
    expect(
      within(surface()).getByRole("button", { name: en.log.addExercise }),
    ).toHaveFocus();
  });

  it("the undo message waits while Undo has focus", async () => {
    const ctx = await seeded();
    await lastTime(ctx, "barbell-bench-press", [{ weight_value: 80, reps: 8 }]);
    const [card] = await startAndAdd(ctx, [BENCH]);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      await userEvent.click(
        within(card as HTMLElement).getByRole("button", {
          name: "Set 1 options",
        }),
      );
      await userEvent.click(
        screen.getByRole("menuitem", { name: en.log.deleteSet }),
      );
      const undo = await screen.findByRole("button", { name: en.log.undo });
      act(() => {
        undo.focus();
      });
      await act(() => vi.advanceTimersByTimeAsync(10000));
      expect(
        screen.getByRole("button", { name: en.log.undo }),
      ).toBeInTheDocument();
      act(() => {
        undo.blur();
      });
      await act(() => vi.advanceTimersByTimeAsync(6100));
      expect(screen.queryByRole("button", { name: en.log.undo })).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("the undo message lives in a region that stays mounted", async () => {
    const ctx = await seeded();
    await startAndAdd(ctx, [BENCH]);
    const surface = screen.getByRole("region", { name: en.workout.title });
    const region = within(surface).getByRole("status", {
      name: en.log.undoRegion,
    });
    expect(region).toBeEmptyDOMElement();
  });

  it("+ Set copies the last set", async () => {
    const ctx = await seeded();
    await lastTime(ctx, "barbell-bench-press", [{ weight_value: 80, reps: 8 }]);
    const [card] = await startAndAdd(ctx, [BENCH]);
    await userEvent.click(
      within(card as HTMLElement).getByRole("button", { name: en.log.addSet }),
    );
    await waitFor(() => {
      expect(rows(card as HTMLElement)).toHaveLength(2);
    });
    const second = rows(card as HTMLElement)[1] as HTMLElement;
    expect(second).toHaveAccessibleName("Set 2");
    expect(weightValue(second)).toHaveAccessibleName("Weight, 80 kg");
    expect(repsValue(second)).toHaveAccessibleName("Reps, 8");
  });

  it("a warm-up is labelled W and hides RIR; RIR can be set on working sets", async () => {
    const ctx = await seeded();
    await lastTime(ctx, "barbell-bench-press", [{ weight_value: 80, reps: 8 }]);
    const [card] = await startAndAdd(ctx, [BENCH]);
    let row = rows(card as HTMLElement)[0] as HTMLElement;
    await userEvent.click(within(row).getByRole("button", { name: /^RIR/ }));
    await userEvent.click(screen.getByRole("radio", { name: "2" }));
    expect(
      within(row).getByRole("button", { name: /^RIR/ }),
    ).toHaveAccessibleName("RIR 2");
    await userEvent.click(
      within(row).getByRole("button", { name: "Set 1 options" }),
    );
    await userEvent.click(
      screen.getByRole("menuitemradio", { name: en.log.setType.warmup }),
    );
    await waitFor(() => {
      expect(rows(card as HTMLElement)[0]).toHaveAccessibleName("Set W");
    });
    row = rows(card as HTMLElement)[0] as HTMLElement;
    expect(within(row).queryByRole("button", { name: /^RIR/ })).toBeNull();
    await waitFor(async () => {
      expect((await storedSets(ctx))[0]).toMatchObject({
        set_type: "warmup",
        rir: null,
      });
    });
  });

  it("delete a set then Undo restores it", async () => {
    const ctx = await seeded();
    await lastTime(ctx, "barbell-bench-press", [{ weight_value: 80, reps: 8 }]);
    const [card] = await startAndAdd(ctx, [BENCH]);
    await userEvent.click(
      within(card as HTMLElement).getByRole("button", {
        name: "Set 1 options",
      }),
    );
    await userEvent.click(
      screen.getByRole("menuitem", { name: en.log.deleteSet }),
    );
    await waitFor(() => {
      expect(
        within(card as HTMLElement).queryAllByRole("group", { name: /^Set / }),
      ).toHaveLength(0);
    });
    const toast = undoToast();
    expect(toast).toHaveTextContent(en.log.setDeleted);
    await userEvent.click(
      within(toast).getByRole("button", { name: en.log.undo }),
    );
    await waitFor(() => {
      expect(rows(card as HTMLElement)).toHaveLength(1);
    });
    expect(screen.queryByRole("button", { name: en.log.undo })).toBeNull();
  });

  it("a second delete replaces the toast and the first stays deleted", async () => {
    const ctx = await seeded();
    await lastTime(ctx, "barbell-bench-press", [
      { weight_value: 80, reps: 8 },
      { weight_value: 90, reps: 6 },
    ]);
    const [card] = await startAndAdd(ctx, [BENCH]);
    const del = async (label: string) => {
      await userEvent.click(
        within(card as HTMLElement).getByRole("button", {
          name: `Set ${label} options`,
        }),
      );
      await userEvent.click(
        screen.getByRole("menuitem", { name: en.log.deleteSet }),
      );
    };
    await del("1");
    await waitFor(() => {
      expect(rows(card as HTMLElement)).toHaveLength(1);
    });
    await del("1");
    await waitFor(() => {
      expect(
        within(card as HTMLElement).queryAllByRole("group", { name: /^Set / }),
      ).toHaveLength(0);
    });
    expect(screen.getAllByRole("button", { name: en.log.undo })).toHaveLength(
      1,
    );
    await userEvent.click(screen.getByRole("button", { name: en.log.undo }));
    await waitFor(() => {
      expect(rows(card as HTMLElement)).toHaveLength(1);
    });
    expect(
      weightValue(rows(card as HTMLElement)[0] as HTMLElement),
    ).toHaveAccessibleName("Weight, 90 kg");
  });

  it("the undo toast goes away after 6 seconds", async () => {
    const ctx = await seeded();
    await lastTime(ctx, "barbell-bench-press", [{ weight_value: 80, reps: 8 }]);
    const [card] = await startAndAdd(ctx, [BENCH]);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      await userEvent.click(
        within(card as HTMLElement).getByRole("button", {
          name: "Set 1 options",
        }),
      );
      await userEvent.click(
        screen.getByRole("menuitem", { name: en.log.deleteSet }),
      );
      await screen.findByRole("button", { name: en.log.undo });
      await act(() => vi.advanceTimersByTimeAsync(5500));
      expect(
        screen.getByRole("button", { name: en.log.undo }),
      ).toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(600));
      expect(screen.queryByRole("button", { name: en.log.undo })).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("remove exercise then Undo restores it with its sets", async () => {
    const ctx = await seeded();
    await lastTime(ctx, "barbell-bench-press", [
      { weight_value: 80, reps: 8 },
      { weight_value: 90, reps: 6 },
    ]);
    await startAndAdd(ctx, [BENCH]);
    await userEvent.click(
      within(surface()).getByRole("button", { name: `Options for ${BENCH}` }),
    );
    await userEvent.click(
      screen.getByRole("menuitem", { name: en.log.removeExercise }),
    );
    await waitFor(() => {
      expect(
        within(surface()).queryByRole("article", { name: BENCH }),
      ).toBeNull();
    });
    expect(undoToast()).toHaveTextContent(en.log.exerciseRemoved);
    await userEvent.click(screen.getByRole("button", { name: en.log.undo }));
    const card = await within(surface()).findByRole("article", { name: BENCH });
    expect(rows(card)).toHaveLength(2);
  });

  it("a bodyweight exercise shows BW and steps below zero", async () => {
    const ctx = await seeded();
    const [card] = await startAndAdd(ctx, ["Pull Ups"]);
    const row = rows(card as HTMLElement)[0] as HTMLElement;
    expect(weightValue(row)).toHaveAccessibleName("Weight, BW");
    await userEvent.click(
      within(row).getByRole("button", { name: en.log.weightDown }),
    );
    expect(weightValue(row)).toHaveAccessibleName("Weight, −2.5 kg");
    await waitFor(async () => {
      expect((await storedSets(ctx))[0]?.weight_value).toBe(-2.5);
    });
  });

  it("drag motion is off when the device asks for reduced motion", async () => {
    const ctx = await seeded();
    routerRef.current = (
      await renderApp("/workout", { ctx, reducedMotion: true })
    ).router;
    await userEvent.click(
      await screen.findByRole("button", { name: en.workout.start }),
    );
    await userEvent.click(
      await within(surface()).findByRole("button", {
        name: en.log.addExercise,
      }),
    );
    const picker = await screen.findByRole("dialog", { name: en.picker.title });
    await pickExercise(picker, BENCH);
    await pickExercise(picker, "Pull Ups");
    await userEvent.click(
      within(picker).getByRole("button", { name: /^Add \(/ }),
    );
    const handle = await within(surface()).findByRole("button", {
      name: `Reorder ${BENCH}`,
    });
    handle.focus();
    await userEvent.keyboard(" ");
    await userEvent.keyboard("{ArrowDown}");
    const moving = handle.closest("article")?.parentElement;
    expect(moving?.style.transition ?? "").toBe("");
    await userEvent.keyboard("{Escape}");
  });

  it("drag motion is on by default", async () => {
    const ctx = await seeded();
    await startAndAdd(ctx, [BENCH, "Pull Ups"]);
    const handle = within(surface()).getByRole("button", {
      name: `Reorder ${BENCH}`,
    });
    handle.focus();
    await userEvent.keyboard(" ");
    await userEvent.keyboard("{ArrowDown}");
    const moving = handle.closest("article")?.parentElement;
    expect(moving?.style.transition ?? "").not.toBe("");
    await userEvent.keyboard("{Escape}");
  });

  it("adds several exercises in tap order", async () => {
    const ctx = await seeded();
    await startAndAdd(ctx, ["Pull Ups", BENCH]);
    const names = within(surface())
      .getAllByRole("article")
      .map((a) => a.getAttribute("aria-label"));
    expect(names).toEqual(["Pull Ups", BENCH]);
  });
});

describe("the card's weight unit", () => {
  const menu = async (card: HTMLElement) => {
    await userEvent.click(
      within(card).getByRole("button", { name: `Options for ${BENCH}` }),
    );
    return screen.getByRole("menu");
  };
  const unitRadio = (m: HTMLElement, unit: "kg" | "lb") =>
    within(m).getByRole("menuitemradio", {
      name: unit === "kg" ? en.log.unitKg : en.log.unitLb,
    });

  it("Weight in lb converts the card and offers Undo", async () => {
    const ctx = await seeded();
    await lastTime(ctx, "barbell-bench-press", [
      { weight_value: 22.5, reps: 5 },
    ]);
    const [card] = await startAndAdd(ctx, [BENCH]);
    const m = await menu(card as HTMLElement);
    expect(unitRadio(m, "kg")).toHaveAttribute("aria-checked", "true");
    await userEvent.click(unitRadio(m, "lb"));
    const row = () => rows(card as HTMLElement)[0] as HTMLElement;
    await waitFor(() => {
      expect(weightValue(row())).toHaveAccessibleName("Weight, 50 lb");
    });
    const toast = undoToast();
    expect(toast.textContent).toContain("Weights now in lb");
    // Last time is told apart from today's lb by its own unit.
    expect(
      within(card as HTMLElement).getByText("Last: 22.5 kg×5"),
    ).toBeTruthy();
    expect(unitRadio(await menu(card as HTMLElement), "lb")).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await userEvent.keyboard("{Escape}");
    await userEvent.click(
      within(toast).getByRole("button", { name: en.log.undo }),
    );
    await waitFor(() => {
      expect(weightValue(row())).toHaveAccessibleName("Weight, 22.5 kg");
    });
  });

  it("a weight being typed is saved before the switch", async () => {
    const ctx = await seeded();
    const [card] = await startAndAdd(ctx, [BENCH]);
    const row = rows(card as HTMLElement)[0] as HTMLElement;
    await userEvent.click(weightValue(row));
    await userEvent.type(
      within(row).getByRole("textbox", { name: en.log.weight }),
      "30",
    );
    await userEvent.click(unitRadio(await menu(card as HTMLElement), "lb"));
    await waitFor(async () => {
      expect((await storedSets(ctx))[0]).toMatchObject({
        weight_value: 66,
        weight_unit: "lb",
      });
    });
    await waitFor(() => {
      expect(
        weightValue(rows(card as HTMLElement)[0] as HTMLElement),
      ).toHaveAccessibleName("Weight, 66 lb");
    });
  });

  it("picking the current unit does nothing", async () => {
    const ctx = await seeded();
    await lastTime(ctx, "barbell-bench-press", [
      { weight_value: 100, reps: 5 },
    ]);
    const [card] = await startAndAdd(ctx, [BENCH]);
    await userEvent.click(unitRadio(await menu(card as HTMLElement), "kg"));
    expect(screen.queryByText(/Weights now in/)).toBeNull();
    expect((await storedSets(ctx))[0]?.weight_value).toBe(100);
  });

  it("a card with no sets has no unit choice", async () => {
    const ctx = await seeded();
    const [card] = await startAndAdd(ctx, [BENCH]);
    await userEvent.click(
      within(card as HTMLElement).getByRole("button", {
        name: "Set 1 options",
      }),
    );
    await userEvent.click(
      screen.getByRole("menuitem", { name: en.log.deleteSet }),
    );
    await waitFor(() => {
      expect(rows(card as HTMLElement)).toHaveLength(0);
    });
    const m = await menu(card as HTMLElement);
    expect(within(m).queryByRole("menuitemradio")).toBeNull();
  });
});

it("replaces an unstarted exercise from its options", async () => {
  const ctx = await seeded();
  await startAndAdd(ctx, [BENCH]);
  await userEvent.click(
    within(surface()).getByRole("button", { name: `Options for ${BENCH}` }),
  );
  await userEvent.click(screen.getByRole("menuitem", { name: en.log.swap }));
  const picker = await screen.findByRole("dialog", { name: en.log.swap });
  await pickExercise(picker, "Barbell Curl");
  await userEvent.click(
    within(picker).getByRole("button", { name: en.log.swap }),
  );
  expect(
    await within(surface()).findByRole("article", { name: "Barbell Curl" }),
  ).toBeVisible();
  expect(within(surface()).queryByRole("article", { name: BENCH })).toBeNull();
});

it("previews warm-ups from the working load, edits reps and undoes only the generated rows", async () => {
  const ctx = await seeded();
  await lastTime(ctx, "barbell-bench-press", [{ weight_value: 100, reps: 5 }]);
  const [card] = await startAndAdd(ctx, [BENCH]);
  if (!card) throw Error();
  await userEvent.click(
    within(card).getByRole("button", { name: "Options for " + BENCH }),
  );
  await userEvent.click(
    screen.getByRole("menuitem", { name: en.warmups.title }),
  );
  const sheet = within(
    await screen.findByRole("dialog", { name: en.warmups.title }),
  );
  expect(sheet.getByRole("textbox", { name: /Working weight/ })).toHaveValue(
    "100",
  );
  const field = await sheet.findByRole("textbox", { name: "Reps at 40 kg" });
  const add = sheet.getByRole("button", { name: en.warmups.add });
  await userEvent.clear(field);
  expect(add).toBeDisabled();
  await userEvent.type(field, "9");
  await userEvent.click(sheet.getByRole("checkbox", { name: /60 kg/ }));
  await userEvent.click(add);
  await waitFor(() => {
    expect(rows(card)).toHaveLength(3);
  });
  expect(repsValue(rows(card)[0] as HTMLElement)).toHaveTextContent("9");
  expect(weightValue(rows(card)[1] as HTMLElement)).toHaveTextContent("80");
  await userEvent.click(
    within(undoToast()).getByRole("button", { name: en.log.undo }),
  );
  await waitFor(() => {
    expect(rows(card)).toHaveLength(1);
  });
  expect(weightValue(rows(card)[0] as HTMLElement)).toHaveTextContent("100");
});
