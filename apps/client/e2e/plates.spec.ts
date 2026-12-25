import { expect, test, type Page } from "@playwright/test";
import en from "../src/i18n/en.json" with { type: "json" };
import {
  openDiary,
  BENCH,
  card,
  firstSet,
  overflowsIn,
  startWith,
  surface,
} from "./helpers.ts";

/** Types a weight into the first set of bench, without ticking it. */
async function typeWeight(page: Page, weight: string) {
  const row = firstSet(page, BENCH);
  await row.getByRole("button", { name: /^Weight,/ }).click();
  await row.getByRole("textbox", { name: en.log.weight }).fill(weight);
  await row.getByRole("textbox", { name: en.log.weight }).press("Enter");
}

async function openPlates(page: Page) {
  await card(page, BENCH)
    .getByRole("button", { name: `Plates for ${BENCH}` })
    .click();
  const panel = page.getByRole("dialog", { name: en.plates.panel.title });
  await expect(panel).toBeVisible();
  return panel;
}

test("load the bar: up to a loadable weight, a lighter bar, fewer plates", async ({
  page,
}) => {
  await startWith(page, [BENCH]);
  await typeWeight(page, "81");
  let panel = await openPlates(page);
  await expect(panel).toContainText("81 kg can't be loaded exactly");
  await expect(
    panel.getByRole("button", { name: "Down to 80 kg" }),
  ).toBeVisible();
  await panel.getByRole("button", { name: "Up to 82.5 kg" }).click();
  await expect(panel).toContainText("Per side: 25 · 5 · 1.25 kg");
  await expect(
    firstSet(page, BENCH).getByRole("button", { name: /^Weight, 82\.5 kg/ }),
  ).toBeVisible();

  await panel.getByText("15 kg", { exact: true }).click();
  await expect(panel).toContainText("Per side: 25 · 5 · 2.5 · 1.25 kg");
  await page.keyboard.press("Escape");
  panel = await openPlates(page);
  await expect(panel.getByRole("radio", { name: "15 kg" })).toBeChecked();
  await page.keyboard.press("Escape");

  // Without 1.25 kg plates, 82.5 on a 15 kg bar no longer loads.
  await surface(page)
    .getByRole("button", { name: en.workout.minimize })
    .click();
  await page
    .getByRole("navigation", { name: en.nav.label })
    .getByRole("link", { name: en.nav.settings })
    .click();
  const plates = page.getByRole("group", { name: en.plates.settings.title });
  await plates.getByRole("switch", { name: "1.25 kg" }).click();
  await expect(plates.getByRole("switch", { name: "1.25 kg" })).toHaveAttribute(
    "aria-checked",
    "false",
  );
  await page.getByRole("button", { name: en.workout.open }).click();
  panel = await openPlates(page);
  await expect(panel).toContainText("82.5 kg can't be loaded exactly");
});

test("a gym with lb plates: the set stays in kg", async ({ page }) => {
  await openDiary(page, "/settings");
  const plates = page.getByRole("group", { name: en.plates.settings.title });
  await plates.getByText("lb", { exact: true }).click();
  await expect(plates.getByRole("switch", { name: "45 lb" })).toBeVisible();
  await startWith(page, [BENCH]);
  await typeWeight(page, "101");
  const panel = await openPlates(page);
  await expect(panel).toContainText("101 kg (≈ 222.7 lb)");
  await panel.getByRole("button", { name: "Up to 102 kg" }).click();
  await expect(panel).toContainText("Per side: 45 · 45 lb");
  await expect(panel).toContainText("225 lb on the bar");
  await expect(
    firstSet(page, BENCH).getByRole("button", { name: /^Weight, 102 kg/ }),
  ).toBeVisible();
});

test("the panel fits 360 px at 200% text", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await startWith(page, [BENCH]);
  await typeWeight(page, "142.5");
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  const panel = await openPlates(page);
  await expect(panel).toContainText("Per side:");
  expect(await overflowsIn(page, '[role="dialog"]')).toBe(false);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
});

test("the card header fits 360 px at 200% text", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await startWith(page, [BENCH]);
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  const header = card(page, BENCH).locator("header");
  await expect(
    header.getByRole("button", { name: `Plates for ${BENCH}` }),
  ).toBeVisible();
  expect(await overflowsIn(page, "article header")).toBe(false);
  for (const name of [`Plates for ${BENCH}`, `Options for ${BENCH}`]) {
    const box = await header.getByRole("button", { name }).boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
  }
  const title = await header.getByRole("heading").boundingBox();
  const plates = await header
    .getByRole("button", { name: `Plates for ${BENCH}` })
    .boundingBox();
  expect((title?.x ?? 0) + (title?.width ?? 0)).toBeLessThanOrEqual(
    (plates?.x ?? 0) + 1,
  );
});

test("on a short screen the whole panel can be reached", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 400 });
  await startWith(page, [BENCH]);
  await typeWeight(page, "81");
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  const panel = await openPlates(page);
  // The sheet sits at the bottom: too tall, and its top would be cut off.
  for (const part of [
    panel.getByText("Set 1 · 81 kg"),
    panel.getByRole("button", { name: "Up to 82.5 kg" }),
    panel.getByRole("textbox", { name: en.plates.panel.otherBar }),
  ]) {
    await part.scrollIntoViewIfNeeded();
    await expect(part).toBeInViewport({ ratio: 1 });
  }
});

test("the empty and loaded bar span almost the whole panel", async ({
  page,
}) => {
  await startWith(page, [BENCH]);
  for (const weight of ["20", "100"]) {
    await typeWeight(page, weight);
    const panel = await openPlates(page);
    const bar = panel.locator("[data-bar-drawing]");
    await expect(bar).toBeVisible();
    expect(
      await bar.evaluate((el) => {
        const panel = el.closest('[role="dialog"]');
        if (!panel || !el.firstElementChild || !el.lastElementChild) return 0;
        return (
          (el.lastElementChild.getBoundingClientRect().right -
            el.firstElementChild.getBoundingClientRect().left) /
          panel.clientWidth
        );
      }),
    ).toBeGreaterThan(0.82);
    await page.keyboard.press("Escape");
  }
});

test("plate settings group the switches and custom removal into full-width rows", async ({
  page,
}) => {
  await openDiary(page, "/settings");
  const plates = page.getByRole("group", { name: en.plates.settings.title });
  await plates.getByRole("textbox").fill("3");
  await plates
    .getByRole("button", { name: en.plates.settings.add, exact: true })
    .click();
  const custom = page.getByRole("switch", { name: "3 kg", exact: true });
  await expect(custom).toBeVisible();
  const rows = plates.locator(".setting-row");
  await expect(rows.filter({ has: custom }).getByRole("button")).toBeVisible();
  const corners = await rows.evaluateAll((items) =>
    items.map((item) => {
      const css = getComputedStyle(item);
      return [
        parseFloat(css.borderTopLeftRadius),
        parseFloat(css.borderBottomLeftRadius),
      ];
    }),
  );
  expect(corners[0]?.[0]).toBeGreaterThan(corners[1]?.[0] ?? 0);
  expect(corners.at(-1)?.[1]).toBeGreaterThan(corners[1]?.[1] ?? 0);
});

test("warm-up calculator adds a loadable ramp, persists it and avoids duplicates", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await startWith(page, [BENCH]);
  await typeWeight(page, "100");
  const open = async () => {
    await card(page, BENCH)
      .getByRole("button", { name: "Options for " + BENCH })
      .click();
    await page.getByRole("menuitem", { name: en.warmups.title }).click();
    return page.getByRole("dialog", { name: en.warmups.title });
  };
  const panel = await open();
  await expect(panel.getByRole("checkbox")).toHaveCount(3);
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  expect(await overflowsIn(page, '[role="dialog"]')).toBe(false);
  await panel.getByRole("button", { name: en.warmups.add }).click();
  const warmups = card(page, BENCH).getByRole("group", {
    name: "Set W",
    exact: true,
  });
  await expect(warmups).toHaveCount(3);
  await page.reload();
  await expect(warmups).toHaveCount(3);
  for (const [i, weight] of [40, 60, 80].entries()) {
    await expect(
      warmups
        .nth(i)
        .getByRole("button", { name: "Weight, " + String(weight) + " kg" }),
    ).toBeVisible();
  }
  const again = await open();
  await expect(again.getByText(en.warmups.present)).toHaveCount(3);
  await expect(
    again.getByRole("button", { name: en.warmups.add }),
  ).toBeDisabled();
});
