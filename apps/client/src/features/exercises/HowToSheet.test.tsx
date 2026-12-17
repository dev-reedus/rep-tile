// @vitest-environment jsdom
import { CATALOG, loadInstructions } from "@reptile/exercise-data";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import en from "../../i18n/en.json";
import { initI18n } from "../../i18n/i18n.ts";
import type { Language } from "../../i18n/language.ts";
import { HowToSheet } from "./HowToSheet.tsx";

const bench = CATALOG.find((e) => e.slug === "barbell-bench-press");
if (bench === undefined) throw new Error("no bench seed");
const benchRow = {
  id: bench.id,
  name: bench.names.en,
  primary_muscles: bench.primary,
  secondary_muscles: bench.secondary,
};
const steps = {
  en: (await loadInstructions("en"))[bench.id] ?? [],
  it: (await loadInstructions("it"))[bench.id] ?? [],
};

beforeAll(async () => {
  await initI18n("en");
});
afterEach(async () => {
  cleanup();
  await initI18n("en");
});

function setup(exercise: typeof benchRow = benchRow, lang: Language = "en") {
  const onClose = vi.fn<() => void>();
  render(<HowToSheet exercise={exercise} lang={lang} onClose={onClose} />);
  return { onClose };
}

describe("HowToSheet", () => {
  it("shows the numbered steps and the map for a library exercise", async () => {
    setup();
    const sheet = screen.getByRole("dialog", { name: "Barbell bench press" });
    const list = await within(sheet).findByRole("list", {
      name: en.howTo.cues,
    });
    const items = within(list).getAllByRole("listitem");
    expect(steps.en.length).toBeGreaterThan(0);
    expect(items.map((li) => li.textContent)).toEqual(steps.en);
    expect(within(sheet).getByRole("img")).toBeTruthy();
  });

  it("shows the animation, then the steps, then the map", async () => {
    setup();
    const sheet = screen.getByRole("dialog", { name: "Barbell bench press" });
    await within(sheet).findByRole("list", { name: en.howTo.cues });
    const video = within(sheet).getByLabelText(
      "Barbell bench press demonstration",
    );
    expect(video.tagName).toBe("VIDEO");
    const order = [...sheet.querySelectorAll("video, ol, svg[role=img]")].map(
      (el) => el.tagName.toLowerCase(),
    );
    expect(order).toEqual(["video", "ol", "svg"]);
  });

  it("shows Italian steps in Italian", async () => {
    await initI18n("it");
    setup(benchRow, "it");
    const sheet = screen.getByRole("dialog", { name: bench.names.it });
    expect(await within(sheet).findByText(steps.it[0] ?? "")).toBeTruthy();
  });

  it("custom exercise: name and map only", () => {
    setup({
      id: "0190f0c0-0000-7000-8000-000000000001",
      name: "My curl",
      primary_muscles: ["biceps"],
      secondary_muscles: [],
    });
    const sheet = screen.getByRole("dialog", { name: "My curl" });
    expect(
      within(sheet).queryByRole("list", { name: en.howTo.cues }),
    ).toBeNull();
    expect(sheet.querySelector("p, ol, video, img")).toBeNull();
    expect(within(sheet).getByRole("img")).toBeTruthy();
  });

  it("focus starts on the title, not the Close button at the bottom", () => {
    setup();
    expect(
      screen.getByRole("heading", { name: "Barbell bench press" }),
    ).toHaveFocus();
  });

  it("Close and Escape call onClose", async () => {
    const user = userEvent.setup();
    const { onClose } = setup();
    await user.click(screen.getByRole("button", { name: en.howTo.close }));
    expect(onClose).toHaveBeenCalledTimes(1);
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
