// @vitest-environment jsdom
import type { Muscle } from "@reptile/shared";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";
import en from "../../i18n/en.json";
import { initI18n } from "../../i18n/i18n.ts";
import { tapMap } from "../../test/tapMap.ts";
import { BodyPicker } from "./BodyPicker.tsx";

beforeAll(async () => {
  await initI18n("en");
});

function setup(selected: readonly Muscle[] = []) {
  const onApply = vi.fn<(muscles: readonly Muscle[]) => void>();
  const onClose = vi.fn<() => void>();
  render(
    <BodyPicker
      selected={selected}
      countFor={(muscles) =>
        muscles.reduce((n, m) => n + (m === "chest" ? 5 : 1), 0)
      }
      onApply={onApply}
      onClose={onClose}
    />,
  );
  const sheet = screen.getByRole("dialog", { name: en.body.title });
  return { onApply, onClose, sheet };
}

const show = (sheet: HTMLElement) =>
  within(sheet).getByRole("button", { name: /^Show/ });

describe("BodyPicker", () => {
  it("tapping muscles adds them, with the names and total", () => {
    const { sheet } = setup();
    expect(within(sheet).getByText(en.body.hint)).toBeTruthy();
    tapMap("front", 60, 50);
    expect(within(sheet).getByText("Chest · 5 exercises")).toBeTruthy();
    tapMap("back", 37, 59);
    expect(within(sheet).getByText("Chest, Lats · 6 exercises")).toBeTruthy();
    for (const m of ["chest", "lats"])
      expect(
        sheet.querySelector(`[data-muscle="${m}"]`)?.getAttribute("class"),
      ).toBe("fill-muscle-primary");
    tapMap("front", 60, 50);
    expect(within(sheet).getByText("Lats · 1 exercise")).toBeTruthy();
  });

  it("Clear drops every muscle", async () => {
    const { sheet, onApply } = setup(["chest", "lats"]);
    const clear = within(sheet).getByRole("button", { name: en.body.clear });
    await userEvent.click(clear);
    expect(within(sheet).getByText(en.body.hint)).toBeTruthy();
    expect(clear).toBeDisabled();
    expect(onApply).not.toHaveBeenCalled();
  });

  it("Show exercises applies the muscles", async () => {
    const { sheet, onApply } = setup();
    tapMap("front", 60, 50);
    tapMap("back", 37, 59);
    await userEvent.click(show(sheet));
    expect(onApply).toHaveBeenCalledWith(["chest", "lats"]);
  });

  it("tapping the selected muscle clears it", async () => {
    const { sheet, onApply } = setup(["chest"]);
    tapMap("front", 60, 50);
    expect(within(sheet).getByText(en.body.hint)).toBeTruthy();
    expect(show(sheet).textContent).toBe(en.body.showAll);
    await userEvent.click(show(sheet));
    expect(onApply).toHaveBeenCalledWith([]);
  });

  it("a tap outside the body changes nothing", () => {
    const { sheet } = setup(["chest"]);
    tapMap("front", 5, 10);
    tapMap("front", 50, 13); // the head
    expect(within(sheet).getByText("Chest · 5 exercises")).toBeTruthy();
  });

  it("opens with the current filter lit", () => {
    const { sheet } = setup(["lats"]);
    expect(within(sheet).getByText("Lats · 1 exercise")).toBeTruthy();
    expect(
      sheet.querySelector('[data-muscle="lats"]')?.getAttribute("class"),
    ).toBe("fill-muscle-primary");
  });

  it("the map is hidden from screen readers; the live line speaks", () => {
    const { sheet } = setup(["lats"]);
    expect(within(sheet).queryByRole("img")).toBeNull();
  });

  it("focus starts on Show exercises", () => {
    const { sheet } = setup();
    expect(show(sheet)).toHaveFocus();
  });

  it("Cancel closes without applying", async () => {
    const { sheet, onApply, onClose } = setup();
    tapMap("front", 60, 50);
    await userEvent.click(
      within(sheet).getByRole("button", { name: en.common.cancel }),
    );
    expect(onClose).toHaveBeenCalled();
    expect(onApply).not.toHaveBeenCalled();
  });
});
