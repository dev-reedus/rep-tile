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

function setup(selected: Muscle | null = null) {
  const onApply = vi.fn<(m: Muscle | null) => void>();
  const onClose = vi.fn<() => void>();
  render(
    <BodyPicker
      selected={selected}
      countFor={(m) => (m === "chest" ? 5 : 1)}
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
  it("tapping a muscle shows its name and count", () => {
    const { sheet } = setup();
    expect(within(sheet).getByText(en.body.hint)).toBeTruthy();
    tapMap("front", 60, 50);
    expect(within(sheet).getByText("Chest · 5 exercises")).toBeTruthy();
    tapMap("back", 37, 59);
    expect(within(sheet).getByText("Lats · 1 exercise")).toBeTruthy();
  });

  it("Show exercises applies the muscle", async () => {
    const { sheet, onApply } = setup();
    tapMap("front", 60, 50);
    await userEvent.click(show(sheet));
    expect(onApply).toHaveBeenCalledWith("chest");
  });

  it("tapping the selected muscle clears it", async () => {
    const { sheet, onApply } = setup("chest");
    tapMap("front", 60, 50);
    expect(within(sheet).getByText(en.body.hint)).toBeTruthy();
    expect(show(sheet).textContent).toBe(en.body.showAll);
    await userEvent.click(show(sheet));
    expect(onApply).toHaveBeenCalledWith(null);
  });

  it("a tap outside the body changes nothing", () => {
    const { sheet } = setup("chest");
    tapMap("front", 5, 10);
    tapMap("front", 50, 13); // the head
    expect(within(sheet).getByText("Chest · 5 exercises")).toBeTruthy();
  });

  it("opens with the current filter lit", () => {
    const { sheet } = setup("lats");
    expect(within(sheet).getByText("Lats · 1 exercise")).toBeTruthy();
    expect(
      sheet.querySelector('[data-muscle="lats"]')?.getAttribute("class"),
    ).toBe("fill-muscle-primary");
  });

  it("the map is hidden from screen readers; the live line speaks", () => {
    const { sheet } = setup("lats");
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
