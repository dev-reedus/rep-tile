import { CATALOG_BY_SLUG } from "@reptile/exercise-data";
import { expect, test, type Page } from "@playwright/test";
import en from "../src/i18n/en.json" with { type: "json" };
import { BENCH, card, logFirstSet, startWith } from "./helpers.ts";

const bench = CATALOG_BY_SLUG.get("barbell-bench-press");
if (bench === undefined) throw new Error("no bench");
const DEMO = `${BENCH} demonstration`;

async function plays(page: Page) {
  const video = page.getByLabel(DEMO);
  await expect(video).toBeVisible();
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime), {
      timeout: 10_000,
    })
    .toBeGreaterThan(0);
}

test("the exercise page plays the animation", async ({ page }) => {
  await page.goto(`/exercises/${bench.id}`);
  await plays(page);
});

test("the animation plays offline once it has played", async ({
  context,
  page,
  browserName,
}) => {
  test.skip(
    browserName !== "chromium",
    "Playwright runs service workers on Chromium only",
  );
  await page.goto(`/exercises/${bench.id}`);
  await page
    .waitForFunction(() => navigator.serviceWorker.controller !== null, null, {
      timeout: 15_000,
    })
    .catch(async () => {
      await page.reload();
      await page.waitForFunction(
        () => navigator.serviceWorker.controller !== null,
      );
    });
  // Played under the service worker, so the video is in its cache.
  await page.reload();
  await plays(page);
  await context.setOffline(true);
  await page.reload();
  await plays(page);
});

test("without media the app still logs and How to shows the muscles", async ({
  page,
}) => {
  await page.route("**/media/exercises/**", (r) => r.abort());
  await startWith(page, [BENCH]);
  await logFirstSet(page, BENCH, "60", "5");
  await card(page, BENCH)
    .getByRole("button", { name: `Options for ${BENCH}` })
    .click();
  await page.getByRole("menuitem", { name: en.howTo.menu }).click();
  const sheet = page.getByRole("dialog", { name: BENCH });
  await expect(sheet.getByRole("img", { name: /^Works chest/ })).toBeVisible();
});

test("every request stays on the app's origin", async ({ page, baseURL }) => {
  const foreign: string[] = [];
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (
      url.protocol.startsWith("http") &&
      url.origin !== new URL(baseURL ?? "").origin
    )
      foreign.push(r.url());
  });
  await startWith(page, [BENCH]);
  await logFirstSet(page, BENCH, "60", "5");
  // On phones the open workout covers the tab bar.
  await page.goto("/exercises");
  await page.getByRole("searchbox", { name: en.picker.search }).fill("curl");
  await page
    .getByRole("link", { name: /^Barbell curl/ })
    .first()
    .click();
  await expect(page.getByRole("heading", { name: /curl/i })).toBeVisible();
  expect(foreign).toEqual([]);
});

test("the picker opens and filters the full library quickly", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "chromium-desktop", "timing on desktop only");
  await page.goto("/workout");
  await page.getByRole("button", { name: en.workout.start }).click();
  const started = Date.now();
  await page
    .getByRole("region", { name: en.workout.title, exact: true })
    .getByRole("button", { name: en.log.addExercise })
    .click();
  const picker = page.getByRole("dialog", { name: en.picker.title });
  await expect(picker.getByRole("listitem").first()).toBeVisible();
  await picker.getByRole("searchbox").fill("lateral raise");
  await expect(
    picker.getByRole("button", { name: "Lateral raise", exact: true }),
  ).toBeVisible();
  expect(Date.now() - started).toBeLessThan(1000);
});
