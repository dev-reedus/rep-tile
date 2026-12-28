// @vitest-environment jsdom
import { CATALOG } from "@reptile/exercise-data";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { DbContext } from "../../db/context.ts";
import { getActiveWorkout } from "../../db/queries.ts";
import { listRows } from "../../db/repository.ts";
import { syncCatalog } from "../../db/catalogSync.ts";
import { testContext } from "../../db/test/helpers.ts";
import en from "../../i18n/en.json";
import { pickExercise } from "../../test/pickExercise.ts";
import { initI18n } from "../../i18n/i18n.ts";
import { renderApp } from "../../test/renderApp.tsx";

beforeAll(async () => {
  await initI18n("en");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const NAMES = ["Barbell Deadlift", "Pull Ups", "Barbell Bench Press"];
const surface = () => screen.getByRole("region", { name: en.workout.title });
const cardNames = () =>
  within(surface())
    .getAllByRole("article")
    .map((a) => a.getAttribute("aria-label"));

async function setup(): Promise<DbContext> {
  const ctx = await testContext();
  await syncCatalog(ctx);
  await renderApp("/workout", { ctx });
  await userEvent.click(
    await screen.findByRole("button", { name: en.workout.start }),
  );
  await userEvent.click(
    await within(surface()).findByRole("button", { name: en.log.addExercise }),
  );
  const picker = await screen.findByRole("dialog", { name: en.picker.title });
  for (const n of NAMES) await pickExercise(picker, n);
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
  const byId = new Map(CATALOG.map((e) => [e.id, e.names.en]));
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
    await openMenu("Barbell Deadlift");
    await userEvent.click(
      screen.getByRole("menuitem", { name: en.log.moveDown }),
    );
    await waitFor(() => {
      expect(cardNames()).toEqual([
        "Pull Ups",
        "Barbell Deadlift",
        "Barbell Bench Press",
      ]);
    });
    expect(await storedOrder(ctx)).toEqual([
      "Pull Ups",
      "Barbell Deadlift",
      "Barbell Bench Press",
    ]);
  });

  it("Move up is disabled on the first exercise, Move down on the last", async () => {
    await setup();
    await openMenu("Barbell Deadlift");
    expect(
      screen.getByRole("menuitem", { name: en.log.moveUp }),
    ).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    await openMenu("Barbell Bench Press");
    expect(
      screen.getByRole("menuitem", { name: en.log.moveDown }),
    ).toBeDisabled();
    await userEvent.click(
      screen.getByRole("menuitem", { name: en.log.moveUp }),
    );
    await waitFor(() => {
      expect(cardNames()).toEqual([
        "Barbell Deadlift",
        "Barbell Bench Press",
        "Pull Ups",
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
      name: "Reorder Barbell Deadlift",
    });
    handle.focus();
    await userEvent.keyboard(" ");
    await userEvent.keyboard("{ArrowDown}");
    await userEvent.keyboard(" ");
    await waitFor(async () => {
      expect(await storedOrder(ctx)).toEqual([
        "Pull Ups",
        "Barbell Deadlift",
        "Barbell Bench Press",
      ]);
    });
    await waitFor(() => {
      expect(cardNames()).toEqual([
        "Pull Ups",
        "Barbell Deadlift",
        "Barbell Bench Press",
      ]);
    });
  });
});

it("creates a circuit, advances focus, rests after the round and cancels rest on undo", async () => {
  const ctx = await setup();
  await openMenu("Barbell Deadlift");
  await userEvent.click(
    screen.getByRole("menuitem", { name: en.groups.create }),
  );
  const dialog = within(screen.getByRole("dialog", { name: en.groups.create }));
  const save = dialog.getByRole("button", { name: en.common.save });
  expect(save).toBeDisabled();
  for (const name of NAMES.slice(1))
    await userEvent.click(dialog.getByRole("checkbox", { name }));
  await userEvent.click(save);
  await screen.findByText("Circuit · A3");
  const cards = NAMES.map((name) =>
    within(within(surface()).getByRole("article", { name })),
  );
  for (const card of cards)
    await userEvent.click(card.getByRole("button", { name: en.log.repsUp }));
  const done = cards.map((card) =>
    card.getByRole("button", { name: en.log.done }),
  );
  const rest = () => screen.queryByRole("region", { name: en.rest.title });
  for (const [i, button] of done.entries()) {
    await userEvent.click(button);
    const next = cards[i + 1];
    if (next) {
      await waitFor(() => {
        expect(next.getByRole("group", { name: /^Set 1/ })).toHaveFocus();
      });
      expect(rest()).toBeNull();
    }
  }
  await waitFor(() => {
    expect(rest()).toBeVisible();
  });
  await userEvent.click(done[0] as HTMLElement);
  await waitFor(() => {
    expect(rest()).toBeNull();
  });
  await openMenu("Barbell Deadlift");
  await userEvent.click(screen.getByRole("menuitem", { name: en.groups.edit }));
  await userEvent.click(
    screen.getByRole("button", { name: en.groups.ungroup }),
  );
  await waitFor(() => {
    expect(screen.queryByText("Circuit · A3")).toBeNull();
  });
  expect(
    (await listRows(ctx, "sets")).filter((s) => s.completed_at),
  ).toHaveLength(2);
});
