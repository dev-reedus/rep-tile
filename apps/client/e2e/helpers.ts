import { expect, type Locator, type Page } from "@playwright/test";
import en from "../src/i18n/en.json" with { type: "json" };

/** Follow the normal offline path on a new install, keeping deep links intact. */
export async function openDiary(page: Page, path: string) {
  await page.goto(path);
  const offline = page.getByRole("button", { name: en.welcome.offline });
  const nav = page.getByRole("navigation", { name: en.nav.label });
  await offline.or(nav).first().waitFor();
  if (await offline.isVisible()) {
    await offline.click();
    // Another navigation or reload must wait for the welcome write to commit.
    await nav.waitFor();
  }
}

/** Opens one of the app's dropdowns and picks the option with that text. */
export async function choose(select: Locator, name: string) {
  await select.click();
  await select.page().getByRole("option", { name, exact: true }).click();
}

export const surface = (page: Page) =>
  page.getByRole("region", { name: en.workout.title, exact: true });
export const BENCH = "Barbell Bench Press";

export async function startWith(page: Page, names: string[]) {
  await openDiary(page, "/workout");
  await page.getByRole("button", { name: en.workout.start }).click();
  await surface(page).getByRole("button", { name: en.log.addExercise }).click();
  const picker = page.getByRole("dialog", { name: en.picker.title });
  for (const n of names) {
    await picker.getByRole("searchbox").fill(n);
    await picker.getByRole("button", { name: n, exact: true }).click();
  }
  await picker.getByRole("button", { name: /^Add \(/ }).click();
  await expect(picker).toBeHidden();
  // Closing the picker queues the write. Wait for the committed rows before
  // a caller navigates away or reloads the document.
  for (const name of names) await expect(card(page, name)).toBeVisible();
}

export const card = (page: Page, name: string) =>
  surface(page).getByRole("article", { name });
export const firstSet = (page: Page, name: string) =>
  card(page, name).getByRole("group", { name: /^Set / }).first();

/** Types a weight and reps into the first set of `name` and ticks it. */
export async function logFirstSet(
  page: Page,
  name: string,
  weight: string,
  reps: string,
) {
  const row = firstSet(page, name);
  await row.getByRole("button", { name: /^Weight,/ }).click();
  await row.getByRole("textbox", { name: en.log.weight }).fill(weight);
  await row.getByRole("textbox", { name: en.log.weight }).press("Enter");
  await row.getByRole("button", { name: /^Reps,/ }).click();
  await row.getByRole("textbox", { name: en.log.reps }).fill(reps);
  await row.getByRole("textbox", { name: en.log.reps }).press("Enter");
  await row.getByRole("button", { name: en.log.done }).click();
  await expect(row.getByRole("button", { name: en.log.done })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
}

/** True when anything inside `selector` scrolls sideways (ellipsis text excepted). */
export function overflowsIn(page: Page, selector: string) {
  return page
    .locator(selector)
    .first()
    .evaluate((el) =>
      [el, ...el.querySelectorAll<HTMLElement>("*")].some(
        (n) =>
          n.scrollWidth > n.clientWidth + 1 &&
          getComputedStyle(n).overflowX !== "visible" &&
          getComputedStyle(n).textOverflow !== "ellipsis" &&
          // Screen-reader-only text is clipped to 1 px on purpose.
          !n.classList.contains("sr-only"),
      ),
    );
}
