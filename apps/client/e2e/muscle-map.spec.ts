import { expect, test, type Page } from "@playwright/test";
import en from "../src/i18n/en.json" with { type: "json" };
import { openDiary, BENCH, overflowsIn } from "./helpers.ts";

/** Clicks the Body sheet's map at a point in shape units of a view. */
async function tapMap(
  page: Page,
  view: "front" | "back",
  x: number,
  y: number,
) {
  const map = page.getByRole("dialog", { name: en.body.title }).locator("svg");
  const b = await map.boundingBox();
  if (b === null) throw new Error("no map");
  // The 210 × 200 drawing is fitted and centred; figures start 2 units down.
  const s = Math.min(b.width / 210, b.height / 200);
  const left = b.x + (b.width - 210 * s) / 2;
  const top = b.y + (b.height - 200 * s) / 2;
  await page.mouse.click(
    left + (x + (view === "back" ? 110 : 0)) * s,
    top + (y + 2) * s,
  );
}

const bodyButton = (page: Page) =>
  page.getByRole("button", { name: en.body.button, exact: true });

test("tapping the chest filters the exercises", async ({ page }) => {
  await openDiary(page, "/exercises");
  await bodyButton(page).click();
  await tapMap(page, "front", 60, 50);
  await expect(page.getByText(/^Chest · \d+ exercises$/)).toBeVisible();
  await tapMap(page, "back", 20.7, 59.7);
  await expect(
    page.getByText(/^Chest, Triceps · \d+ exercises$/),
  ).toBeVisible();
  await page.getByRole("button", { name: en.body.show }).click();
  await expect(page.getByRole("dialog", { name: en.body.title })).toBeHidden();
  for (const name of [en.muscles.chest, en.muscles.triceps])
    await expect(
      page
        .getByRole("group", { name: en.picker.muscle })
        .getByRole("button", { name }),
    ).toHaveAttribute("aria-pressed", "true");
  // The list renders only rows near the screen, and with a wide font long
  // names wrap: narrow to barbell lifts so the bench press is among them.
  await page.getByRole("searchbox", { name: en.picker.search }).fill("Barbell");
  const list = page.getByRole("list", { name: en.exercises.title });
  await expect(list.getByText(BENCH, { exact: true })).toBeVisible();
  await expect(list.getByText("Barbell Curl", { exact: true })).toBeHidden();
});

test("the exercise page shows its muscles", async ({ page }) => {
  await openDiary(page, "/exercises");
  await page.getByRole("searchbox", { name: en.picker.search }).fill(BENCH);
  await page
    .getByRole("link", { name: new RegExp(BENCH) })
    .first()
    .click();
  await expect(
    page.getByRole("img", { name: "Works chest; also front delts, triceps" }),
  ).toBeVisible();
});

test("the Body sheet fits 360 px at 200% text", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await openDiary(page, "/exercises");
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  await bodyButton(page).click();
  await tapMap(page, "front", 60, 50);
  const show = page.getByRole("button", { name: en.body.show });
  await expect(show).toBeInViewport();
  expect(await overflowsIn(page, '[role="dialog"]')).toBe(false);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
});

/** WCAG contrast between two computed `rgb(r, g, b)` colours. */
function contrast(a: string, b: string): number {
  const lum = (c: string) => {
    const [r, g, bl] = (c.match(/\d+/g) ?? []).slice(0, 3).map((v) => {
      const x = Number(v) / 255;
      return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

test("the light theme keeps idle, secondary and primary apart", async ({
  page,
}) => {
  await openDiary(page, "/settings");
  const light = page.getByRole("radio", { name: en.settings.themes.light });
  await light.click();
  await expect(light).toBeChecked();
  await openDiary(page, "/exercises");
  await page.getByRole("searchbox", { name: en.picker.search }).fill(BENCH);
  await page
    .getByRole("link", { name: new RegExp(BENCH) })
    .first()
    .click();
  await expect(page.getByRole("img", { name: /^Works chest/ })).toBeVisible();
  const c = await page.evaluate(() => {
    const fill = (m: string) => {
      const el = document.querySelector(`[data-muscle="${m}"]`);
      return el === null ? "" : getComputedStyle(el).fill;
    };
    return {
      idle: fill("quads"),
      secondary: fill("triceps"),
      primary: fill("chest"),
      bg: getComputedStyle(document.body).backgroundColor,
    };
  });
  expect(contrast(c.idle, c.bg)).toBeGreaterThanOrEqual(1.5);
  expect(contrast(c.secondary, c.idle)).toBeGreaterThanOrEqual(1.5);
  expect(contrast(c.primary, c.secondary)).toBeGreaterThanOrEqual(1.5);
  expect(contrast(c.primary, c.idle)).toBeGreaterThanOrEqual(3);
});
