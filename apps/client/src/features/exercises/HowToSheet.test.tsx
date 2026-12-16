// @vitest-environment jsdom
import { howToFor, SEED_EXERCISES } from "@reptile/exercise-data";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import en from "../../i18n/en.json";
import { initI18n } from "../../i18n/i18n.ts";
import type { Language } from "../../i18n/language.ts";
import { HowToSheet } from "./HowToSheet.tsx";

const bench = SEED_EXERCISES.find((e) => e.slug === "barbell-bench-press");
if (bench === undefined) throw new Error("no bench seed");
const benchRow = {
  id: bench.id,
  name: bench.names.en,
  primary_muscles: bench.primary,
  secondary_muscles: bench.secondary,
};
const benchHowTo = howToFor(bench.id);
if (benchHowTo === undefined) throw new Error("no bench how-to");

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
  it("shows the description, numbered cues and the map for a library exercise", () => {
    setup();
    const sheet = screen.getByRole("dialog", { name: "Barbell bench press" });
    expect(within(sheet).getByText(benchHowTo.description.en)).toBeTruthy();
    const items = within(
      within(sheet).getByRole("list", { name: en.howTo.cues }),
    ).getAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toEqual(benchHowTo.cues.en);
    expect(within(sheet).getByRole("img")).toBeTruthy();
  });

  it("shows Italian text in Italian", async () => {
    await initI18n("it");
    setup(benchRow, "it");
    const sheet = screen.getByRole("dialog", { name: bench.names.it });
    expect(within(sheet).getByText(benchHowTo.description.it)).toBeTruthy();
    expect(within(sheet).getByText(benchHowTo.cues.it[0] ?? "")).toBeTruthy();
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
    expect(sheet.querySelector("p, ol")).toBeNull();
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
