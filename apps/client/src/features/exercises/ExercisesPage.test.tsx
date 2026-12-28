// @vitest-environment jsdom
import { CATALOG, isLoggable } from "@reptile/exercise-data";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { syncCatalog } from "../../db/catalogSync.ts";
import {
  addExercise,
  addSet,
  addWorkout,
  addWorkoutExercise,
  testContext,
} from "../../db/test/helpers.ts";
import { waitFor } from "@testing-library/react";
import en from "../../i18n/en.json";
import { initI18n } from "../../i18n/i18n.ts";
import { chooseOption } from "../../test/chooseOption.ts";
import { renderApp } from "../../test/renderApp.tsx";
import { tapMap } from "../../test/tapMap.ts";

beforeAll(async () => {
  await initI18n("en");
});
afterEach(() => {
  vi.unstubAllGlobals();
});

async function open() {
  const ctx = await testContext();
  await syncCatalog(ctx);
  await renderApp("/exercises", { ctx });
  const list = await screen.findByRole("list", { name: en.exercises.title });
  await within(list).findByText("Barbell Deadlift");
  return list;
}

const names = (list: HTMLElement) =>
  within(list)
    .getAllByRole("listitem")
    .map((li) => li.querySelector("strong")?.textContent);

describe("Exercises tab", () => {
  it("lists the whole library sorted by display name", async () => {
    const list = await open();
    const all = names(list);
    expect(all).toHaveLength(
      CATALOG.filter((e) => isLoggable(e.tracking)).length,
    );
    expect(
      [...all].sort((a, b) => (a ?? "").localeCompare(b ?? "", "en")),
    ).toEqual(all);
  });

  it("My exercises lists only the ones the user added", async () => {
    const ctx = await testContext();
    await syncCatalog(ctx);
    const mine = await addExercise(ctx, {
      name: "My sled drag",
      is_custom: true,
    });
    const workout = await addWorkout(ctx);
    const logged = await addWorkoutExercise(ctx, workout.id, mine.id);
    await addSet(ctx, logged.id);
    await renderApp("/exercises", { ctx });
    const list = await screen.findByRole("list", { name: en.exercises.title });
    await within(list).findByText("Barbell Deadlift");
    await chooseOption(
      screen.getByRole("combobox", { name: en.shortcuts.view }),
      en.shortcuts.mine,
    );
    await waitFor(() => {
      expect(names(list)).toEqual(["My sled drag"]);
    });
    const row = within(list).getByRole("listitem");
    expect(row).toHaveTextContent(en.exercises.mine);
    await waitFor(() => {
      expect(row).toHaveTextContent("1 workout ·");
    });
  });

  it("My exercises explains itself when empty", async () => {
    await open();
    await chooseOption(
      screen.getByRole("combobox", { name: en.shortcuts.view }),
      en.shortcuts.mine,
    );
    expect(await screen.findByText(en.shortcuts.noMine)).toBeInTheDocument();
  });

  it("rows name the secondary muscles", async () => {
    const list = await open();
    const li = within(list).getByText("Barbell Deadlift").closest("li");
    expect(li).toHaveTextContent(/Also works: \w+/);
  });

  it("search filters it, in either language", async () => {
    const list = await open();
    await userEvent.type(
      screen.getByRole("searchbox", { name: en.picker.search }),
      "stacco",
    );
    const hits = names(list);
    // "Stacco" is Barbell Deadlift's exact Italian alias, so it ranks first.
    expect(hits[0]).toBe("Barbell Deadlift");
    expect(hits).toEqual(
      expect.arrayContaining([
        "Barbell Romanian Deadlift",
        "Deficit Dumbbell Romanian Deadlift",
      ]),
    );
  });

  it("muscles and equipment are not hidden from screen readers", async () => {
    const list = await open();
    const li = within(list)
      .getByText("Barbell Deadlift")
      .closest("li") as HTMLElement;
    expect(li.querySelector("a [aria-hidden]")).toBeNull();
    expect(li).toHaveTextContent(en.equipment.barbell);
  });

  it("rows show a still, never an animation", async () => {
    const list = await open();
    const li = within(list)
      .getByText("Barbell Deadlift")
      .closest("li") as HTMLElement;
    expect(li.querySelector("img")).not.toBeNull();
    expect(list.querySelector("video")).toBeNull();
  });

  it("shows no results text", async () => {
    await open();
    await userEvent.type(
      screen.getByRole("searchbox", { name: en.picker.search }),
      "zzz",
    );
    expect(screen.getByText(en.picker.noResults)).toBeInTheDocument();
  });

  it("a muscle chip filters", async () => {
    const list = await open();
    const chips = screen.getByRole("group", { name: en.picker.muscle });
    await userEvent.click(
      within(chips).getByRole("button", { name: en.muscles.calves }),
    );
    const hits = names(list);
    expect(hits).toEqual(
      expect.arrayContaining([
        "Machine Seated Calf Raises",
        "Standing Calf Raise (Machine)",
      ]),
    );
    expect(hits).not.toContain("Barbell Bench Press");
  });

  it("several muscle chips narrow the list, and survive leaving the page", async () => {
    const ctx = await testContext();
    await syncCatalog(ctx);
    // A link from before several muscles could be picked.
    const { router } = await renderApp("/exercises?muscle=triceps", { ctx });
    const list = await screen.findByRole("list", { name: en.exercises.title });
    const chip = (name: string) =>
      within(screen.getByRole("group", { name: en.picker.muscle })).getByRole(
        "button",
        { name },
      );
    await within(list).findByText("Cable Bar Pushdown");
    expect(chip(en.muscles.triceps)).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(chip(en.muscles.chest));
    await waitFor(() => {
      expect(names(list)).not.toContain("Cable Bar Pushdown");
    });
    await userEvent.click(
      within(list).getByRole("link", { name: /^Barbell Bench Press/ }),
    );
    await screen.findByRole("heading", { name: "Barbell Bench Press" });
    router.history.back();
    await screen.findByRole("group", { name: en.picker.muscle });
    for (const name of [en.muscles.chest, en.muscles.triceps])
      expect(chip(name)).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(chip(en.muscles.chest));
    await userEvent.click(chip(en.muscles.triceps));
    await waitFor(() => {
      expect(router.state.location.search).toEqual({});
    });
  });

  it("a row opens the exercise's progress", async () => {
    const ctx = await testContext();
    await syncCatalog(ctx);
    const { router } = await renderApp("/exercises", { ctx });
    const list = await screen.findByRole("list", { name: en.exercises.title });
    await userEvent.click(
      await within(list).findByRole("link", { name: /^Barbell Deadlift/ }),
    );
    const id = CATALOG.find((e) => e.slug === "barbell-deadlift")?.id;
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/exercises/${id ?? ""}`);
    });
  });

  it("coming back from an exercise keeps the search and filters", async () => {
    const ctx = await testContext();
    await syncCatalog(ctx);
    const { router } = await renderApp("/exercises", { ctx });
    const list = await screen.findByRole("list", { name: en.exercises.title });
    await userEvent.type(
      screen.getByRole("searchbox", { name: en.picker.search }),
      "stacco",
    );
    await userEvent.click(
      within(
        screen.getByRole("group", { name: en.picker.equipment }),
      ).getByRole("button", { name: en.equipment.barbell }),
    );
    await userEvent.click(
      await within(list).findByRole("link", { name: /^Barbell Deadlift/ }),
    );
    await screen.findByRole("heading", { name: "Barbell Deadlift" });
    router.history.back();
    expect(
      await screen.findByRole("searchbox", { name: en.picker.search }),
    ).toHaveValue("stacco");
    expect(
      within(
        screen.getByRole("group", { name: en.picker.equipment }),
      ).getByRole("button", { name: en.equipment.barbell }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("a muscle picked on the body scrolls its chip into view", async () => {
    const scrolled = vi.fn<(this: Element) => void>();
    Element.prototype.scrollIntoView = scrolled;
    await open();
    await userEvent.click(screen.getByRole("button", { name: en.body.button }));
    tapMap("front", 76.3, 174.5); // shin
    await userEvent.click(
      screen.getByRole("button", { name: /^Show exercises/ }),
    );
    const chip = within(
      screen.getByRole("group", { name: en.picker.muscle }),
    ).getByRole("button", { name: en.muscles.calves });
    expect(scrolled.mock.contexts).toContain(chip);
  });

  it("the Body button filters the list", async () => {
    const list = await open();
    await userEvent.click(screen.getByRole("button", { name: en.body.button }));
    tapMap("front", 21.8, 46.1); // side delt
    await userEvent.click(
      screen.getByRole("button", { name: /^Show exercises/ }),
    );
    expect(screen.queryByRole("dialog", { name: en.body.title })).toBeNull();
    const chips = screen.getByRole("group", { name: en.picker.muscle });
    expect(
      within(chips).getByRole("button", { name: en.muscles.side_delts }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(names(list)).toContain("Dumbbell Lateral Raise");
    expect(names(list)).not.toContain("Barbell Deadlift");
  });
});
