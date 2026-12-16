// @vitest-environment jsdom
import { SEED_EXERCISES } from "@reptile/exercise-data";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { DbContext } from "../../db/context.ts";
import { notifyDbChanged } from "../../db/react/changes.ts";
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
import { updateSet } from "../workout/actions.ts";
import { setPlateOn, setPlatesUnit } from "./plates.ts";

beforeAll(async () => {
  await initI18n("en");
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const id = (slug: string) =>
  SEED_EXERCISES.find((e) => e.slug === slug)?.id as string;
const BENCH = "Barbell bench press";

type S = { w: number | null; unit?: "kg" | "lb"; done?: boolean };

/** A live workout with these exercises and sets, open on the surface. */
async function live(
  exercises: { slug: string; sets: S[] }[],
  prepare?: (ctx: DbContext) => Promise<void>,
) {
  const ctx = await testContext();
  await seedExercises(ctx, SEED_EXERCISES);
  const w = await addWorkout(ctx, {
    started_at: "2026-01-01T00:00:00.000Z",
    ended_at: null,
    local_date: "2026-01-01",
  });
  const setIds: string[] = [];
  for (const [p, e] of exercises.entries()) {
    const we = await addWorkoutExercise(ctx, w.id, id(e.slug), {
      position: p,
    });
    for (const [i, s] of e.sets.entries()) {
      const row = await addSet(ctx, we.id, {
        position: i,
        weight_value: s.w,
        weight_unit: s.unit ?? "kg",
        reps: 5,
        completed_at: s.done === true ? "2026-01-01T00:10:00.000Z" : null,
      });
      setIds.push(row.id);
    }
  }
  await prepare?.(ctx);
  await renderApp("/workout?workout=open", { ctx });
  await screen.findByRole("region", { name: en.workout.title });
  return { ctx, setIds };
}

const openPlates = async (name = BENCH) => {
  await userEvent.click(
    await screen.findByRole("button", { name: `Plates for ${name}` }),
  );
  return screen.findByRole("dialog", { name: en.plates.panel.title });
};

describe("Plates button", () => {
  it("only barbell cards have it", async () => {
    await live([
      { slug: "barbell-bench-press", sets: [{ w: 60 }] },
      { slug: "dumbbell-bench-press", sets: [{ w: 20 }] },
    ]);
    expect(
      await screen.findByRole("button", { name: `Plates for ${BENCH}` }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Plates for Dumbbell bench press" }),
    ).toBeNull();
  });
});

describe("Plates panel", () => {
  it("first unticked set, plates per side", async () => {
    await live([
      {
        slug: "barbell-bench-press",
        sets: [{ w: 60, done: true }, { w: 80 }, { w: 80 }],
      },
    ]);
    const panel = await openPlates();
    expect(panel).toHaveTextContent("Set 2 · 80 kg");
    expect(panel).toHaveTextContent("Per side: 25 · 5 kg");
    expect(within(panel).getByRole("radio", { name: "20 kg" })).toBeChecked();
    expect(within(panel).queryByRole("button", { name: /^Up to/ })).toBeNull();
  });

  it("all ticked: the last set", async () => {
    await live([
      {
        slug: "barbell-bench-press",
        sets: [
          { w: 60, done: true },
          { w: 70, done: true },
        ],
      },
    ]);
    expect(await openPlates()).toHaveTextContent("Set 2 · 70 kg");
  });

  it("unloadable weight: up and down", async () => {
    await live([{ slug: "barbell-bench-press", sets: [{ w: 81 }] }]);
    const panel = await openPlates();
    expect(panel).toHaveTextContent("81 kg can't be loaded exactly");
    expect(
      within(panel).getByRole("button", { name: "Down to 80 kg" }),
    ).toBeInTheDocument();
    await userEvent.click(
      within(panel).getByRole("button", { name: "Up to 82.5 kg" }),
    );
    await waitFor(() => {
      expect(panel).toHaveTextContent("Per side: 25 · 5 · 1.25 kg");
    });
    expect(panel).toHaveTextContent("Set 1 · 82.5 kg");
    expect(within(panel).queryByRole("button", { name: /^Up to/ })).toBeNull();
    expect(
      screen.getByRole("button", { name: /^Weight, 82\.5 kg/ }),
    ).toBeInTheDocument();
  });

  it("after ↑ focus stays in the panel, so Escape still closes it", async () => {
    await live([{ slug: "barbell-bench-press", sets: [{ w: 81 }] }]);
    const panel = await openPlates();
    await userEvent.click(
      within(panel).getByRole("button", { name: "Up to 82.5 kg" }),
    );
    await waitFor(() => {
      expect(panel).toHaveTextContent("Per side: 25 · 5 · 1.25 kg");
    });
    expect(panel.contains(document.activeElement)).toBe(true);
    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: en.plates.panel.title }),
      ).toBeNull();
    });
  });

  it("below the bar: only up; at the bar: just the bar", async () => {
    await live([{ slug: "barbell-bench-press", sets: [{ w: 15 }] }]);
    const panel = await openPlates();
    expect(panel).toHaveTextContent(en.plates.panel.belowBar);
    expect(
      within(panel).queryByRole("button", { name: /^Down to/ }),
    ).toBeNull();
    await userEvent.click(
      within(panel).getByRole("button", { name: "Up to 20 kg" }),
    );
    await waitFor(() => {
      expect(panel).toHaveTextContent(en.plates.panel.justBar);
    });
    expect(within(panel).queryByRole("button", { name: /^Up to/ })).toBeNull();
  });

  it("no weight yet", async () => {
    await live([{ slug: "barbell-bench-press", sets: [{ w: null }] }]);
    expect(await openPlates()).toHaveTextContent(en.plates.panel.noWeight);
  });

  it("the bar is per exercise and remembered", async () => {
    await live([
      { slug: "barbell-bench-press", sets: [{ w: 80 }] },
      { slug: "barbell-back-squat", sets: [{ w: 100 }] },
    ]);
    let panel = await openPlates();
    await userEvent.click(within(panel).getByRole("radio", { name: "15 kg" }));
    await waitFor(() => {
      expect(panel).toHaveTextContent("Per side: 25 · 5 · 2.5 kg");
    });
    await userEvent.keyboard("{Escape}");
    panel = await openPlates();
    expect(within(panel).getByRole("radio", { name: "15 kg" })).toBeChecked();
    const other = within(panel).getByRole("textbox", {
      name: en.plates.panel.otherBar,
    });
    await userEvent.type(other, "12,5{Enter}");
    await waitFor(() => {
      expect(panel).toHaveTextContent("Per side: 25 · 5 · 2.5 · 1.25 kg");
    });
    expect(
      within(panel)
        .getAllByRole("radio")
        .some((r) => (r as HTMLInputElement).checked),
    ).toBe(false);
    await userEvent.keyboard("{Escape}");
    panel = await openPlates("Barbell back squat");
    expect(within(panel).getByRole("radio", { name: "20 kg" })).toBeChecked();
  });

  it("a typed bar is kept when the panel closes; a bad one is flagged", async () => {
    await live([{ slug: "barbell-bench-press", sets: [{ w: 80 }] }]);
    let panel = await openPlates();
    let other = within(panel).getByRole("textbox", {
      name: en.plates.panel.otherBar,
    });
    await userEvent.type(other, "abc{Enter}");
    expect(other).toHaveAttribute("aria-invalid", "true");
    expect(panel).toHaveTextContent(en.plates.panel.badBar);
    await userEvent.clear(other);
    await userEvent.type(other, "12,5");
    await userEvent.keyboard("{Escape}");
    panel = await openPlates();
    await waitFor(() => {
      expect(panel).toHaveTextContent("Per side: 25 · 5 · 2.5 · 1.25 kg");
    });
    other = within(panel).getByRole("textbox", {
      name: en.plates.panel.otherBar,
    });
    expect(other).not.toHaveAttribute("aria-invalid", "true");
  });

  it("a weight typed just before tapping Plates is the one shown", async () => {
    await live([{ slug: "barbell-bench-press", sets: [{ w: 80 }] }]);
    const row = await screen.findByRole("group", { name: /^Set 1/ });
    await userEvent.click(
      within(row).getByRole("button", { name: /^Weight,/ }),
    );
    const input = within(row).getByRole("textbox", { name: en.log.weight });
    await userEvent.clear(input);
    await userEvent.type(input, "100");
    const panel = await openPlates();
    // Opens only once the typed weight is saved: never the old one first.
    expect(panel).toHaveTextContent("Set 1 · 100 kg");
    expect(panel).toHaveTextContent("Per side: 25 · 15 kg");
  });

  it("a set in lb with kg plates: converted, and the set stays in lb", async () => {
    await live([
      { slug: "barbell-bench-press", sets: [{ w: 135, unit: "lb" }] },
    ]);
    const panel = await openPlates();
    expect(panel).toHaveTextContent("Set 1 · 135 lb (≈ 61.2 kg)");
    expect(within(panel).getByRole("radio", { name: "20 kg" })).toBeChecked();
    expect(
      within(panel).getByRole("button", { name: "Down to 132 lb" }),
    ).toBeInTheDocument();
    await userEvent.click(
      within(panel).getByRole("button", { name: "Up to 138 lb" }),
    );
    await waitFor(() => {
      expect(panel).toHaveTextContent("Per side: 20 · 1.25 kg");
    });
    expect(panel).toHaveTextContent("62.5 kg on the bar");
    expect(
      screen.getByRole("button", { name: /^Weight, 138 lb/ }),
    ).toBeInTheDocument();
  });

  it("kg sets with lb plates: up and down in kg, plates in lb", async () => {
    await live(
      [{ slug: "barbell-bench-press", sets: [{ w: 101 }] }],
      async (ctx) => {
        await setPlatesUnit(ctx, "lb");
      },
    );
    const panel = await openPlates();
    expect(panel).toHaveTextContent("Set 1 · 101 kg (≈ 222.7 lb)");
    expect(within(panel).getByRole("radio", { name: "45 lb" })).toBeChecked();
    expect(
      within(panel).getByRole("button", { name: "Down to 100 kg" }),
    ).toBeInTheDocument();
    await userEvent.click(
      within(panel).getByRole("button", { name: "Up to 102 kg" }),
    );
    await waitFor(() => {
      expect(panel).toHaveTextContent("Per side: 45 · 45 lb");
    });
    expect(panel).toHaveTextContent("225 lb on the bar");
    // Loaded: the real weight on the bar is enough, no second "≈" figure.
    expect(panel).not.toHaveTextContent("≈");
    expect(
      screen.getByRole("button", { name: /^Weight, 102 kg/ }),
    ).toBeInTheDocument();
  });

  it("no lb plates switched on, with lb plates", async () => {
    await live(
      [{ slug: "barbell-bench-press", sets: [{ w: 101 }] }],
      async (ctx) => {
        await setPlatesUnit(ctx, "lb");
        for (const w of [45, 35, 25, 10, 5, 2.5])
          await setPlateOn(ctx, "lb", w, false);
      },
    );
    expect(await openPlates()).toHaveTextContent(en.plates.panel.noPlates);
  });

  it("no plates switched on", async () => {
    await live(
      [{ slug: "barbell-bench-press", sets: [{ w: 81 }] }],
      async (ctx) => {
        for (const w of [25, 20, 15, 10, 5, 2.5, 1.25])
          await setPlateOn(ctx, "kg", w, false);
      },
    );
    const panel = await openPlates();
    expect(panel).toHaveTextContent(en.plates.panel.noPlates);
    expect(
      within(panel).getByRole("link", { name: en.nav.settings }),
    ).toBeInTheDocument();
    expect(within(panel).queryByRole("button", { name: /^Up to/ })).toBeNull();
  });

  it("an edit while open recalculates", async () => {
    const { ctx, setIds } = await live([
      { slug: "barbell-bench-press", sets: [{ w: 80 }] },
    ]);
    const panel = await openPlates();
    expect(panel).toHaveTextContent("Per side: 25 · 5 kg");
    await updateSet(ctx, setIds[0] ?? "", { weight_value: 100 });
    notifyDbChanged();
    await waitFor(() => {
      expect(panel).toHaveTextContent("Per side: 25 · 15 kg");
    });
  });
});
