// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../i18n/en.json";
import { initI18n } from "../../i18n/i18n.ts";
import { renderApp } from "../../test/renderApp.tsx";
import { getSetting } from "../../db/settings.ts";
import { getPlateLists } from "./plates.ts";

beforeEach(async () => {
  await initI18n("en");
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const plates = () =>
  screen.findByRole("group", { name: en.plates.settings.title });
const names = (group: HTMLElement) =>
  within(group)
    .getAllByRole("switch")
    .map((s) => s.textContent);

describe("Plates in Settings", () => {
  it("lists the plates of the weight unit as switches", async () => {
    await renderApp("/settings");
    const group = await plates();
    expect(names(group)).toEqual([
      "25 kg",
      "20 kg",
      "15 kg",
      "10 kg",
      "5 kg",
      "2.5 kg",
      "1.25 kg",
    ]);
    expect(
      within(group)
        .getAllByRole("switch")
        .every((s) => s.getAttribute("aria-checked") === "true"),
    ).toBe(true);
  });

  it("switching the unit shows the other list", async () => {
    await renderApp("/settings");
    await userEvent.click(
      await screen.findByRole("radio", { name: en.settings.units.lb }),
    );
    await waitFor(async () => {
      expect(names(await plates())).toEqual([
        "45 lb",
        "35 lb",
        "25 lb",
        "10 lb",
        "5 lb",
        "2.5 lb",
      ]);
    });
  });

  it("switching plates off is saved, even tapped quickly", async () => {
    const { ctx } = await renderApp("/settings");
    const group = await plates();
    await userEvent.click(
      within(group).getByRole("switch", { name: "1.25 kg" }),
    );
    await userEvent.click(
      within(group).getByRole("switch", { name: "2.5 kg" }),
    );
    await waitFor(async () => {
      const kg = (await getPlateLists(ctx)).kg;
      expect(kg.filter((p) => !p.on).map((p) => p.weight)).toEqual([2.5, 1.25]);
    });
    expect(
      within(group).getByRole("switch", { name: "2.5 kg" }),
    ).toHaveAttribute("aria-checked", "false");
  });

  it("two quick taps on one plate leave it on", async () => {
    const { ctx } = await renderApp("/settings");
    const group = await plates();
    const plate = within(group).getByRole("switch", { name: "1.25 kg" });
    await userEvent.dblClick(plate);
    await waitFor(async () => {
      expect(plate).toHaveAttribute("aria-checked", "true");
      expect((await getPlateLists(ctx)).kg.every((p) => p.on)).toBe(true);
    });
  });

  it("adds and removes a custom plate", async () => {
    await renderApp("/settings");
    const group = await plates();
    const field = within(group).getByRole("textbox", {
      name: "Add a plate (kg)",
    });
    await userEvent.type(field, "0,5");
    await userEvent.click(
      within(group).getByRole("button", { name: en.plates.settings.add }),
    );
    expect(
      await within(group).findByRole("switch", { name: "0.5 kg" }),
    ).toBeInTheDocument();
    expect(field).toHaveValue("");
    await userEvent.type(field, "20");
    await userEvent.click(
      within(group).getByRole("button", { name: en.plates.settings.add }),
    );
    expect(
      await within(group).findByText(en.plates.settings.exists),
    ).toBeInTheDocument();
    await userEvent.clear(field);
    await userEvent.type(field, "150");
    await userEvent.click(
      within(group).getByRole("button", { name: en.plates.settings.add }),
    );
    expect(
      await within(group).findByText(en.plates.settings.invalid),
    ).toBeInTheDocument();
    await userEvent.click(
      within(group).getByRole("button", { name: "Remove 0.5 kg" }),
    );
    await waitFor(() => {
      expect(
        within(group).queryByRole("switch", { name: "0.5 kg" }),
      ).toBeNull();
    });
    expect(
      within(group).queryByRole("button", { name: "Remove 20 kg" }),
    ).toBeNull();
  });

  it("a plates unit apart from the app unit", async () => {
    await renderApp("/settings");
    const group = await plates();
    await userEvent.click(within(group).getByRole("radio", { name: "lb" }));
    await waitFor(async () => {
      expect(names(await plates())).toEqual([
        "45 lb",
        "35 lb",
        "25 lb",
        "10 lb",
        "5 lb",
        "2.5 lb",
      ]);
    });
    expect(
      screen.getByRole("radio", { name: en.settings.units.kg }),
    ).toBeChecked();
    expect(
      within(await plates()).getByRole("textbox", {
        name: "Add a plate (lb)",
      }),
    ).toBeInTheDocument();
  });

  it("the plates unit has a visible label and can be pinned", async () => {
    const { ctx } = await renderApp("/settings");
    const group = await plates();
    const unit = within(group).getByRole("radiogroup", {
      name: en.plates.settings.unit,
    });
    expect(within(group).getByText(en.plates.settings.unit)).toBeVisible();
    await userEvent.click(within(unit).getByRole("radio", { name: "kg" }));
    await waitFor(async () => {
      expect(await getSetting(ctx, "plates_unit")).toBe("kg");
    });
  });
});
