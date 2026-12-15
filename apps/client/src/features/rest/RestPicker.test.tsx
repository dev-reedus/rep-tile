// @vitest-environment jsdom
import { SEED_EXERCISES } from "@reptile/exercise-data";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getRow } from "../../db/repository.ts";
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

const BENCH_ID = SEED_EXERCISES.find((e) => e.slug === "barbell-bench-press")
  ?.id as string;
const BENCH = "Barbell bench press";
const REST = /^Rest\b/;

beforeAll(async () => {
  await initI18n("en");
});
beforeEach(() => {
  localStorage.clear();
});
afterEach(() => {
  cleanup();
});

async function setup() {
  const ctx = await testContext();
  await seedExercises(ctx, SEED_EXERCISES);
  const w = await addWorkout(ctx, {
    started_at: new Date(Date.now() - 600_000).toISOString(),
    ended_at: null,
  });
  const we = await addWorkoutExercise(ctx, w.id, BENCH_ID);
  await addSet(ctx, we.id, { position: 0, completed_at: null });
  await addSet(ctx, we.id, { position: 1, completed_at: null });
  await renderApp("/workout?workout=open", { ctx });
  await screen.findByRole("region", { name: en.workout.title });
  return { ctx };
}

const openMenu = async () => {
  await userEvent.click(
    await screen.findByRole("button", { name: `Options for ${BENCH}` }),
  );
  return screen.findByRole("menu");
};
const openPicker = async () => {
  const menu = await openMenu();
  await userEvent.click(
    within(menu).getByRole("menuitem", { name: /^Rest time · / }),
  );
  return screen.findByRole("dialog", { name: `Rest time for ${BENCH}` });
};
const pick = async (dialog: HTMLElement, name: string) => {
  await userEvent.click(within(dialog).getByRole("radio", { name }));
};
const save = async (dialog: HTMLElement) => {
  await userEvent.click(
    within(dialog).getByRole("button", { name: en.rest.picker.save }),
  );
};
const tick = async (i: number) => {
  const b = (await screen.findAllByRole("button", { name: en.log.done }))[i];
  if (b === undefined) throw new Error("no set");
  await userEvent.click(b);
};

describe("rest time per exercise", () => {
  it("the menu shows the current default", async () => {
    await setup();
    const menu = await openMenu();
    expect(
      within(menu).getByRole("menuitem", { name: "Rest time · 3:00" }),
    ).toBeTruthy();
  });

  it("the picker offers ±15, Off and common lengths", async () => {
    await setup();
    const dialog = await openPicker();
    const values = within(dialog)
      .getAllByRole("radio")
      .map((r) => r.textContent);
    expect(values).toEqual([
      "Off",
      "0:30",
      "1:00",
      "1:30",
      "2:00",
      "2:30",
      "3:00",
      "4:00",
      "5:00",
    ]);
    expect(
      within(dialog)
        .getByRole("radio", { name: "3:00" })
        .getAttribute("aria-checked"),
    ).toBe("true");
    await userEvent.click(
      within(dialog).getByRole("button", { name: en.rest.plus }),
    );
    expect(within(dialog).getByRole("status").textContent).toBe("3:15");
    await userEvent.click(
      within(dialog).getByRole("button", { name: en.rest.minus }),
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: en.rest.minus }),
    );
    expect(within(dialog).getByRole("status").textContent).toBe("2:45");
  });

  it("saving sets the default for the next ticks and adds a chip", async () => {
    const { ctx } = await setup();
    await tick(0);
    await screen.findByRole("timer", { name: REST });
    const dialog = await openPicker();
    await pick(dialog, "2:00");
    await save(dialog);
    await waitFor(async () => {
      expect((await getRow(ctx, "exercises", BENCH_ID))?.default_rest_sec).toBe(
        120,
      );
    });
    // The running rest is untouched.
    expect(
      within(screen.getByRole("timer", { name: REST })).getByText(
        /^(3:00|2:5\d)$/,
      ),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Rest 2:00" })).toBeTruthy();
    await tick(1);
    await waitFor(() => {
      expect(
        within(screen.getByRole("timer", { name: REST })).getByText(
          /^(2:00|1:59)$/,
        ),
      ).toBeTruthy();
    });
  });

  it("Cancel and Escape write nothing", async () => {
    const { ctx } = await setup();
    let dialog = await openPicker();
    await pick(dialog, "1:00");
    await userEvent.click(
      within(dialog).getByRole("button", { name: en.common.cancel }),
    );
    dialog = await openPicker();
    await pick(dialog, "1:00");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect((await getRow(ctx, "exercises", BENCH_ID))?.default_rest_sec).toBe(
      180,
    );
  });

  it("Off saves 0 and ticks start no rest", async () => {
    const { ctx } = await setup();
    const dialog = await openPicker();
    await pick(dialog, "Off");
    await save(dialog);
    await waitFor(async () => {
      expect((await getRow(ctx, "exercises", BENCH_ID))?.default_rest_sec).toBe(
        0,
      );
    });
    const menu = await openMenu();
    expect(
      within(menu).getByRole("menuitem", { name: "Rest time · Off" }),
    ).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    await tick(0);
    await waitFor(async () => {
      expect(
        (
          await screen.findAllByRole("button", { name: en.log.done })
        )[0]?.getAttribute("aria-pressed"),
      ).toBe("true");
    });
    expect(screen.queryByRole("timer", { name: REST })).toBeNull();
  });

  it("presets work like radio buttons: one tab stop, arrows move the choice", async () => {
    await setup();
    const dialog = await openPicker();
    const radio = (name: string) => within(dialog).getByRole("radio", { name });
    const stops = () =>
      within(dialog)
        .getAllByRole("radio")
        .filter((r) => r.tabIndex === 0)
        .map((r) => r.textContent);
    expect(stops()).toEqual(["3:00"]);
    radio("3:00").focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(radio("4:00")).toHaveAttribute("aria-checked", "true");
    expect(radio("4:00")).toHaveFocus();
    expect(stops()).toEqual(["4:00"]);
    await userEvent.keyboard("{ArrowLeft}{ArrowUp}");
    expect(radio("2:30")).toHaveFocus();
    await userEvent.keyboard("{Home}");
    expect(radio("Off")).toHaveAttribute("aria-checked", "true");
    await userEvent.keyboard("{End}");
    expect(radio("5:00")).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    expect(radio("Off")).toHaveFocus();
    await userEvent.click(
      within(dialog).getByRole("button", { name: en.rest.plus }),
    );
    expect(stops()).toEqual(["Off"]);
  });
});
