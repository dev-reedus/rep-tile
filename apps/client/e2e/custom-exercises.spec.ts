import { expect, test, type Page } from "@playwright/test";
import en from "../src/i18n/en.json" with { type: "json" };
import {
  choose,
  openDiary,
  startWith,
  card,
  surface,
  BENCH,
} from "./helpers.ts";

async function saveExercise(page: Page, name: string) {
  const form = page.getByRole("form", { name: en.custom.title });
  await expect(form.getByRole("textbox", { name: en.custom.name })).toHaveValue(
    name,
  );
  await choose(
    form.getByRole("combobox", { name: en.custom.equipment }),
    en.equipment.other,
  );
  await form
    .getByRole("group", { name: en.custom.primary })
    .getByRole("button", { name: en.muscles.chest })
    .click();
  await form.getByRole("button", { name: en.custom.save }).click();
  await expect(form).toBeHidden();
}

test("create from the library, reload and use in a workout", async ({
  page,
}) => {
  const name = "Incline cable squeeze";
  await openDiary(page, "/exercises");
  await page.getByRole("searchbox").fill(name);
  await page.getByRole("button", { name: en.custom.title }).click();
  await saveExercise(page, name);
  await expect(
    page.getByRole("link", { name: new RegExp(name) }),
  ).toBeVisible();
  await page.reload();
  await startWith(page, [name]);
  await expect(card(page, name)).toBeVisible();
});

test("create in the picker without losing existing selections", async ({
  page,
}) => {
  await openDiary(page, "/workout");
  await page.getByRole("button", { name: en.workout.start }).click();
  await surface(page).getByRole("button", { name: en.log.addExercise }).click();
  const picker = page.getByRole("dialog", { name: en.picker.title });
  await picker.getByRole("searchbox").fill(BENCH);
  await picker.getByRole("button", { name: BENCH, exact: true }).click();
  const create = picker.getByRole("button", { name: en.custom.title });
  await create.click();
  await page.keyboard.press("Escape");
  await expect(
    picker.getByRole("button", { name: BENCH, exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await create.click();
  const name = "Custom press";
  await picker.getByRole("textbox", { name: en.custom.name }).fill(name);
  await saveExercise(page, name);
  await picker.getByRole("button", { name: "Add (2)" }).click();
  await expect(card(page, BENCH)).toBeVisible();
  await expect(card(page, name)).toBeVisible();
});
