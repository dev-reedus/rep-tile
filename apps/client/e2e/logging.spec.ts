import { expect, test } from "@playwright/test";
import en from "../src/i18n/en.json" with { type: "json" };
import it from "../src/i18n/it.json" with { type: "json" };
import {
  openDiary,
  BENCH,
  card,
  firstSet,
  startWith,
  surface,
} from "./helpers.ts";

test("log a set and keep it across a reload", async ({ page }) => {
  await startWith(page, [BENCH]);
  const row = firstSet(page, BENCH);
  await row.getByRole("button", { name: /^Weight,/ }).click();
  await row.getByRole("textbox", { name: en.log.weight }).fill("60");
  await row.getByRole("textbox", { name: en.log.weight }).press("Enter");
  await row.getByRole("button", { name: /^Reps,/ }).click();
  await row.getByRole("textbox", { name: en.log.reps }).fill("8");
  await row.getByRole("textbox", { name: en.log.reps }).press("Enter");
  await row.getByRole("button", { name: en.log.done }).click();
  await expect(row.getByRole("button", { name: en.log.done })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  // The tick shows at once; its save lands a few ms later (under 50 ms
  // measured). A reload that same instant would lose it, so give it time.
  await page.waitForTimeout(300);
  await page.reload();
  const again = firstSet(page, BENCH);
  await expect(
    again.getByRole("button", { name: /^Weight,/ }),
  ).toHaveAccessibleName("Weight, 60 kg");
  await expect(
    again.getByRole("button", { name: /^Reps,/ }),
  ).toHaveAccessibleName("Reps, 8");
  await expect(
    again.getByRole("button", { name: en.log.done }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("search finds exercises in Italian", async ({ page }) => {
  await openDiary(page, "/settings");
  await page.getByRole("radio", { name: "Italiano" }).click();
  await page.getByRole("link", { name: it.nav.workout }).click();
  await page.getByRole("button", { name: it.workout.start }).click();
  const surfaceIt = page.getByRole("region", { name: it.workout.title });
  await surfaceIt.getByRole("button", { name: it.log.addExercise }).click();
  const picker = page.getByRole("dialog", { name: it.picker.title });
  await picker.getByRole("searchbox").fill("stacco");
  await expect(
    picker.getByRole("button", {
      name: "Stacco da terra con bilanciere",
      exact: true,
    }),
  ).toBeVisible();
});

test("Italian decimal entry accepts a dot and displays a comma", async ({
  page,
}) => {
  await startWith(page, [BENCH]);
  await openDiary(page, "/settings");
  await page.getByRole("radio", { name: "Italiano" }).click();
  await page.getByRole("link", { name: it.nav.workout }).click();
  await page.getByRole("button", { name: it.workout.resume }).click();
  await page
    .getByRole("button", { name: /^Peso,/ })
    .first()
    .click();
  const field = page.getByRole("textbox", { name: it.log.weight });
  await expect(field).toHaveAttribute("inputmode", "decimal");
  await field.fill("62.5");
  await field.press("Enter");
  await expect(
    page.getByRole("button", { name: "Peso, 62,5 kg" }),
  ).toBeVisible();
});

test("finish removes unticked sets after confirmation", async ({ page }) => {
  await startWith(page, [BENCH, "Pull Ups"]);
  const row = firstSet(page, BENCH);
  await row.getByRole("button", { name: en.log.repsUp }).click();
  await row.getByRole("button", { name: en.log.done }).click();
  await card(page, BENCH).getByRole("button", { name: en.log.addSet }).click();
  await expect(
    card(page, BENCH).getByRole("group", { name: /^Set / }),
  ).toHaveCount(2);

  await surface(page).getByRole("button", { name: en.workout.finish }).click();
  const dialog = page.getByRole("dialog", {
    name: en.workout.finishConfirm.title,
  });
  await expect(dialog).toContainText("2 sets aren't marked done.");
  await dialog
    .getByRole("button", { name: en.workout.finishConfirm.confirm })
    .click();
  await expect(surface(page)).toBeHidden();
  await expect(
    page.getByRole("region", { name: en.history.summary.title }),
  ).toContainText("1 set");
});

test("set rows still fit at 200% text size", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await startWith(page, [BENCH]);
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  const row = firstSet(page, BENCH);
  const doneBox = await row
    .getByRole("button", { name: en.log.done })
    .boundingBox();
  expect(doneBox).not.toBeNull();
  expect((doneBox?.x ?? 0) + (doneBox?.width ?? 0)).toBeLessThanOrEqual(360);
  const timer = await surface(page).getByRole("timer").boundingBox();
  expect((timer?.x ?? 0) + (timer?.width ?? 0)).toBeLessThanOrEqual(360);
  const overflow = await surface(page).evaluate((el) =>
    [...el.querySelectorAll<HTMLElement>("*")].some(
      (n) =>
        n.scrollWidth > n.clientWidth + 1 &&
        getComputedStyle(n).overflowX !== "visible" &&
        // Text cut short with "…" on purpose is not overflow.
        getComputedStyle(n).textOverflow !== "ellipsis",
    ),
  );
  expect(overflow).toBe(false);
});

test("the exercise picker fills the workout panel", async ({ page }, info) => {
  await openDiary(page, "/workout");
  await page.getByRole("button", { name: en.workout.start }).click();
  await surface(page).getByRole("button", { name: en.log.addExercise }).click();
  const picker = await page
    .getByRole("dialog", { name: en.picker.title })
    .boundingBox();
  const panel = await surface(page).boundingBox();
  // Inside the panel's border box (a 1 px border on desktop).
  for (const k of ["x", "y", "width", "height"] as const) {
    expect(
      Math.abs((picker?.[k] ?? 0) - (panel?.[k] ?? 0)),
    ).toBeLessThanOrEqual(1);
  }
  if (info.project.name === "chromium-desktop") {
    // The panel is a column beside the content, not the whole window.
    expect(panel?.width ?? 0).toBeLessThan(page.viewportSize()?.width ?? 0);
  }
});

test("large set controls accept decimal commas and rapid taps with reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 360, height: 780 });
  await startWith(page, [BENCH]);
  const row = firstSet(page, BENCH);
  const controls = await row.getByRole("button").evaluateAll((buttons) =>
    buttons.map((b) => {
      const { height, width } = b.getBoundingClientRect();
      return { height, width, label: b.getAttribute("aria-label") };
    }),
  );
  expect(controls).toHaveLength(7);
  expect(await row.evaluate((el) => el.clientHeight)).toBe(44);
  for (const control of controls) {
    expect(control.label).toBeTruthy();
    expect(
      Math.min(control.width, control.height),
      control.label ?? "set button",
    ).toBeGreaterThanOrEqual(44);
  }
  await row.getByRole("button", { name: /^Weight,/ }).click();
  const input = row.getByRole("textbox", { name: en.log.weight });
  await expect(input).toHaveAttribute("inputmode", "decimal");
  await input.fill("62,5");
  await input.press("Enter");
  await expect(
    row.getByRole("button", { name: "Weight, 62.5 kg" }),
  ).toBeVisible();
  await row
    .getByRole("button", { name: en.log.repsUp })
    .click({ clickCount: 5 });
  await expect(row.getByRole("button", { name: "Reps, 5" })).toBeVisible();
  await expect(row.getByRole("button", { name: en.log.done })).toBeEnabled();
});

test("set controls stay in one line and weight steps remain available", async ({
  page,
}) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await startWith(page, [BENCH]);
  const row = firstSet(page, BENCH);
  await row.getByRole("button", { name: "Set 1 options" }).click();
  await page.getByRole("menuitem", { name: en.log.weightUp }).click();
  await expect(
    row.getByRole("button", { name: "Weight, 2.5 kg" }),
  ).toBeVisible();
  for (const width of [393, 375, 430, 520]) {
    await page.setViewportSize({ width, height: 852 });
    await expect(row.getByRole("button")).toHaveCount(width === 520 ? 9 : 7);
    expect(await row.evaluate((el) => el.clientHeight)).toBe(44);
  }
  await row.getByRole("button", { name: en.log.weightDown }).click();
  await expect(row.getByRole("button", { name: "Weight, 0 kg" })).toBeVisible();
});

test("desktop keeps both weight steps inline beside the workout", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await startWith(page, [BENCH]);
  const row = firstSet(page, BENCH);
  for (const width of [1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(row.getByRole("button")).toHaveCount(9);
    await expect(row).toHaveCSS("height", "44px");
    await row.getByRole("button", { name: en.log.weightUp }).click();
    await expect(
      row.getByRole("button", { name: "Weight, 2.5 kg" }),
    ).toBeVisible();
    await row.getByRole("button", { name: en.log.weightDown }).click();
    await expect(
      row.getByRole("button", { name: "Weight, 0 kg" }),
    ).toBeVisible();
  }
});
