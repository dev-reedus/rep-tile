// @vitest-environment jsdom
import { SEED_EXERCISES } from "@reptile/exercise-data";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { DbContext } from "../../db/context.ts";
import { getActiveWorkout } from "../../db/queries.ts";
import { listRows } from "../../db/repository.ts";
import { seedExercises } from "../../db/seed.ts";
import { testContext } from "../../db/test/helpers.ts";
import en from "../../i18n/en.json";
import { initI18n } from "../../i18n/i18n.ts";
import { renderApp } from "../../test/renderApp.tsx";

beforeAll(async () => {
  await initI18n("en");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const NAMES = ["Deadlift", "Pull-up", "Barbell bench press"];
const surface = () => screen.getByRole("region", { name: en.workout.title });
const cardNames = () =>
  within(surface())
    .getAllByRole("article")
    .map((a) => a.getAttribute("aria-label"));

async function setup(): Promise<DbContext> {
  const ctx = await testContext();
  await seedExercises(ctx, SEED_EXERCISES);
  await renderApp("/workout", { ctx });
  await userEvent.click(
    await screen.findByRole("button", { name: en.workout.start }),
  );
  await userEvent.click(
    await within(surface()).findByRole("button", { name: en.log.addExercise }),
  );
  const picker = await screen.findByRole("dialog", { name: en.picker.title });
  for (const n of NAMES) {
    await userEvent.click(
      await within(picker).findByRole("button", { name: n }),
    );
  }
  await userEvent.click(
    within(picker).getByRole("button", { name: /^Add \(/ }),
  );
  await waitFor(() => {
    expect(cardNames()).toEqual(NAMES);
  });
  return ctx;
}

async function storedOrder(ctx: DbContext) {
  const w = await getActiveWorkout(ctx);
  const wes = await listRows(ctx, "workout_exercises", {
    where: { workout_id: w?.id ?? "" },
  });
  const byId = new Map(SEED_EXERCISES.map((e) => [e.id, e.names.en]));
  return wes.map((we) => byId.get(we.exercise_id));
}

const openMenu = async (name: string) => {
  await userEvent.click(
    within(surface()).getByRole("button", { name: `Options for ${name}` }),
  );
};

describe("reordering exercises", () => {
  it("Move down via the menu reorders and persists", async () => {
    const ctx = await setup();
    await openMenu("Deadlift");
    await userEvent.click(
      screen.getByRole("menuitem", { name: en.log.moveDown }),
    );
    await waitFor(() => {
      expect(cardNames()).toEqual([
        "Pull-up",
        "Deadlift",
        "Barbell bench press",
      ]);
    });
    expect(await storedOrder(ctx)).toEqual([
      "Pull-up",
      "Deadlift",
      "Barbell bench press",
    ]);
  });

  it("Move up is disabled on the first exercise, Move down on the last", async () => {
    await setup();
    await openMenu("Deadlift");
    expect(
      screen.getByRole("menuitem", { name: en.log.moveUp }),
    ).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    await openMenu("Barbell bench press");
    expect(
      screen.getByRole("menuitem", { name: en.log.moveDown }),
    ).toBeDisabled();
    await userEvent.click(
      screen.getByRole("menuitem", { name: en.log.moveUp }),
    );
    await waitFor(() => {
      expect(cardNames()).toEqual([
        "Deadlift",
        "Barbell bench press",
        "Pull-up",
      ]);
    });
  });

  it("keyboard drag on the handle reorders", async () => {
    const ctx = await setup();
    // jsdom has no layout: give each card a stacked box.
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
    const handle = within(surface()).getByRole("button", {
      name: "Reorder Deadlift",
    });
    handle.focus();
    await userEvent.keyboard(" ");
    await userEvent.keyboard("{ArrowDown}");
    await userEvent.keyboard(" ");
    await waitFor(async () => {
      expect(await storedOrder(ctx)).toEqual([
        "Pull-up",
        "Deadlift",
        "Barbell bench press",
      ]);
    });
    await waitFor(() => {
      expect(cardNames()).toEqual([
        "Pull-up",
        "Deadlift",
        "Barbell bench press",
      ]);
    });
  });
});
