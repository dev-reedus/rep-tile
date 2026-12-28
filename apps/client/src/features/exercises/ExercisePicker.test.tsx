// @vitest-environment jsdom
import { CATALOG } from "@reptile/exercise-data";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DbContext } from "../../db/context.ts";
import { DbProvider } from "../../db/react/DbProvider.tsx";
import { getRow } from "../../db/repository.ts";
import { syncCatalog } from "../../db/catalogSync.ts";
import { testContext } from "../../db/test/helpers.ts";
import en from "../../i18n/en.json";
import { initI18n } from "../../i18n/i18n.ts";
import { handleBack } from "../../platform/backHandlers.ts";
import { chooseOption } from "../../test/chooseOption.ts";
import { tapMap } from "../../test/tapMap.ts";
import { ExercisePicker } from "./ExercisePicker.tsx";

beforeEach(async () => {
  await initI18n("en");
});

const id = (slug: string) => CATALOG.find((e) => e.slug === slug)?.id;

async function open() {
  const ctx: DbContext = await testContext();
  await syncCatalog(ctx);
  const onAdd = vi.fn<(ids: string[]) => void>();
  const onClose = vi.fn<() => void>();
  render(
    <DbProvider ctx={ctx}>
      <ExercisePicker onAdd={onAdd} onClose={onClose} />
    </DbProvider>,
  );
  const dialog = await screen.findByRole("dialog", { name: en.picker.title });
  await within(dialog).findByRole("button", { name: "Barbell Deadlift" });
  return { ctx, onAdd, onClose, dialog };
}

const search = () => screen.getByRole("searchbox", { name: en.picker.search });
const row = (name: string) => screen.queryByRole("button", { name });
const addButton = () => screen.getByRole("button", { name: /^Add \(/ });
// Looking a name up among hundreds of unfiltered rows is slow on CI: narrow first.
const narrow = (query: string) => {
  fireEvent.change(search(), { target: { value: query } });
};

describe("ExercisePicker", () => {
  it("focuses search; typing 'panca' shows bench press", async () => {
    await open();
    expect(search()).toHaveFocus();
    await userEvent.type(search(), "panca");
    expect(row("Barbell Bench Press")).toBeInTheDocument();
    expect(row("Barbell Deadlift")).not.toBeInTheDocument();
  });

  it("rows describe muscles and equipment to screen readers", async () => {
    await open();
    expect(row("Barbell Bench Press")).toHaveAccessibleDescription(
      `${en.muscles.chest} · ${en.equipment.barbell}`,
    );
  });

  it("a muscle chip filters, tapping it again clears", async () => {
    await open();
    const chips = screen.getByRole("group", { name: en.picker.muscle });
    const triceps = within(chips).getByRole("button", {
      name: en.muscles.triceps,
    });
    await userEvent.click(triceps);
    expect(triceps).toHaveAttribute("aria-pressed", "true");
    expect(row("Cable Bar Pushdown")).toBeInTheDocument();
    expect(row("Barbell Curl")).not.toBeInTheDocument();
    await userEvent.click(triceps);
    expect(row("Barbell Curl")).toBeInTheDocument();
  });

  it("an equipment chip filters", async () => {
    await open();
    const chips = screen.getByRole("group", { name: en.picker.equipment });
    await userEvent.click(
      within(chips).getByRole("button", { name: en.equipment.bodyweight }),
    );
    expect(row("Pull Ups")).toBeInTheDocument();
    expect(row("Barbell Deadlift")).not.toBeInTheDocument();
  });

  it("Add is disabled with nothing selected", async () => {
    await open();
    expect(addButton()).toBeDisabled();
  });

  it("selecting two and Add calls onAdd in tap order", async () => {
    const { onAdd } = await open();
    // Search first, as a person would: the full list has hundreds of rows. The
    // selection survives each new search.
    const find = async (name: string) => {
      narrow(name);
      return screen.findByRole("button", { name });
    };
    await userEvent.click(await find("Pull Ups"));
    await userEvent.click(await find("Barbell Bench Press"));
    expect(await find("Pull Ups")).toHaveAttribute("aria-pressed", "true");
    expect(addButton()).toHaveAccessibleName("Add (2)");
    await userEvent.click(row("Pull Ups") as HTMLElement);
    await userEvent.click(row("Pull Ups") as HTMLElement);
    await userEvent.click(addButton());
    expect(onAdd).toHaveBeenCalledWith([
      id("barbell-bench-press"),
      id("pull-up"),
    ]);
  });

  it("the info button opens the how-to without selecting the row", async () => {
    await open();
    narrow("Barbell Bench Press");
    await userEvent.click(
      screen.getByRole("button", { name: "How to do Barbell Bench Press" }),
    );
    expect(
      screen.getByRole("dialog", { name: "Barbell Bench Press" }),
    ).toBeInTheDocument();
    expect(row("Barbell Bench Press")).toHaveAttribute("aria-pressed", "false");
    expect(addButton()).toBeDisabled();
  });

  it("Escape closes only the how-to and keeps the selection", async () => {
    const { onClose } = await open();
    narrow("Barbell Bench Press");
    await userEvent.click(row("Barbell Bench Press") as HTMLElement);
    const info = screen.getByRole("button", {
      name: "How to do Barbell Bench Press",
    });
    await userEvent.click(info);
    await userEvent.keyboard("{Escape}");
    expect(
      screen.queryByRole("dialog", { name: "Barbell Bench Press" }),
    ).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    expect(search()).toBeInTheDocument();
    expect(row("Barbell Bench Press")).toHaveAttribute("aria-pressed", "true");
    expect(info).toHaveFocus();
  });

  it("Android Back closes the picker", async () => {
    const { onClose } = await open();
    act(() => {
      handleBack();
    });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("Android Back in the custom form goes back to the list", async () => {
    const { onClose } = await open();
    await userEvent.type(search(), "zzz unknown");
    await userEvent.click(screen.getByRole("button", { name: /^Create/ }));
    act(() => {
      handleBack();
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(search()).toBeInTheDocument();
  });

  it("Close calls onClose", async () => {
    const { onClose } = await open();
    await userEvent.click(
      screen.getByRole("button", { name: en.picker.close }),
    );
    expect(onClose).toHaveBeenCalled();
  });

  it("no results offers Create with the query", async () => {
    await open();
    await userEvent.type(search(), "My landmine press");
    expect(screen.getByText(en.picker.noResults)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Create “My landmine press”" }),
    ).toBeInTheDocument();
  });

  it("does not offer Create when only a filter hides the match", async () => {
    await open();
    const chips = screen.getByRole("group", { name: en.picker.equipment });
    await userEvent.click(
      within(chips).getByRole("button", { name: en.equipment.kettlebell }),
    );
    await userEvent.type(search(), "Barbell Bench Press");
    expect(screen.getByText(en.picker.noResults)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Create/ })).toBeNull();
  });

  it("the custom form needs a name, equipment and a primary muscle", async () => {
    await open();
    await userEvent.type(search(), "My landmine press");
    await userEvent.click(screen.getByRole("button", { name: /^Create/ }));
    const form = screen.getByRole("form", { name: en.custom.title });
    expect(
      within(form).getByRole("textbox", { name: en.custom.name }),
    ).toHaveValue("My landmine press");
    const save = within(form).getByRole("button", { name: en.custom.save });
    expect(save).toBeDisabled();
    await chooseOption(
      within(form).getByRole("combobox", { name: en.custom.equipment }),
      en.equipment.other,
    );
    expect(save).toBeDisabled();
    const primary = within(form).getByRole("group", {
      name: en.custom.primary,
    });
    await userEvent.click(
      within(primary).getByRole("button", { name: en.muscles.front_delts }),
    );
    expect(save).toBeEnabled();
  });

  it("the custom form previews the muscles on the map", async () => {
    await open();
    await userEvent.type(search(), "My landmine press");
    await userEvent.click(screen.getByRole("button", { name: /^Create/ }));
    const form = screen.getByRole("form", { name: en.custom.title });
    expect(
      within(form).getByRole("img", { name: en.custom.mapEmpty }),
    ).toBeTruthy();
    await userEvent.click(
      within(
        within(form).getByRole("group", { name: en.custom.primary }),
      ).getByRole("button", { name: en.muscles.chest }),
    );
    await userEvent.click(
      within(
        within(form).getByRole("group", { name: en.custom.secondary }),
      ).getByRole("button", { name: en.muscles.triceps }),
    );
    expect(
      within(form).getByRole("img", { name: "Works chest; also triceps" }),
    ).toBeTruthy();
    // The form sits on the page background, so the split lines match it.
    expect(form.querySelector("line")?.getAttribute("class")).toBe("stroke-bg");
  });

  it("saving a custom exercise stores it and selects it", async () => {
    const { ctx, onAdd } = await open();
    await userEvent.type(search(), "My landmine press");
    await userEvent.click(screen.getByRole("button", { name: /^Create/ }));
    const form = screen.getByRole("form", { name: en.custom.title });
    await chooseOption(
      within(form).getByRole("combobox", { name: en.custom.equipment }),
      en.equipment.other,
    );
    await userEvent.click(
      within(
        within(form).getByRole("group", { name: en.custom.primary }),
      ).getByRole("button", {
        name: en.muscles.front_delts,
      }),
    );
    await userEvent.click(
      within(
        within(form).getByRole("group", { name: en.custom.secondary }),
      ).getByRole("button", {
        name: en.muscles.triceps,
      }),
    );
    await userEvent.click(
      within(form).getByRole("button", { name: en.custom.save }),
    );
    await waitFor(() => {
      expect(addButton()).toHaveAccessibleName("Add (1)");
    });
    await userEvent.click(addButton());
    const [ids] = onAdd.mock.calls[0] ?? [[]];
    const saved = await getRow(ctx, "exercises", ids[0] ?? "");
    expect(saved).toMatchObject({
      name: "My landmine press",
      equipment: "other",
      primary_muscles: ["front_delts"],
      secondary_muscles: ["triceps"],
      is_custom: true,
      source: "user",
      default_rest_sec: 120,
      aliases: [],
    });
  });

  it("Cancel in the custom form goes back to the list", async () => {
    await open();
    await userEvent.type(search(), "My landmine press");
    await userEvent.click(screen.getByRole("button", { name: /^Create/ }));
    await userEvent.click(
      screen.getByRole("button", { name: en.common.cancel }),
    );
    expect(search()).toHaveValue("My landmine press");
  });

  it("Escape closes only the Body sheet", async () => {
    const { onClose } = await open();
    await userEvent.type(search(), "press");
    await userEvent.click(screen.getByRole("button", { name: en.body.button }));
    tapMap("front", 60, 50);
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: en.body.title })).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    expect(search()).toHaveValue("press");
    const chips = screen.getByRole("group", { name: en.picker.muscle });
    expect(
      within(chips).getByRole("button", { name: en.muscles.chest }),
    ).toHaveAttribute("aria-pressed", "false");
  });
});
