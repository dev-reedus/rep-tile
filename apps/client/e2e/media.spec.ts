import { CATALOG, CATALOG_BY_SLUG, isLoggable } from "@reptile/exercise-data";
import { expect, test, type Page } from "@playwright/test";
import en from "../src/i18n/en.json" with { type: "json" };
import {
  choose,
  openDiary,
  BENCH,
  card,
  logFirstSet,
  startWith,
  surface,
} from "./helpers.ts";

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
  await openDiary(page, `/exercises/${bench.id}`);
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
  await openDiary(page, `/exercises/${bench.id}`);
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
  await openDiary(page, "/exercises");
  await page.getByRole("searchbox", { name: en.picker.search }).fill("curl");
  await page
    .getByRole("link", { name: /^Barbell Curl/ })
    .first()
    .click();
  await expect(page.getByRole("heading", { name: /curl/i })).toBeVisible();
  expect(foreign).toEqual([]);
});

test("the picker opens and filters the full library quickly", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "chromium-desktop", "timing on desktop only");
  await openDiary(page, "/workout");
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
    picker.getByRole("button", { name: "Dumbbell Lateral Raise", exact: true }),
  ).toBeVisible();
  expect(Date.now() - started).toBeLessThan(1000);
});

test("log a run with seconds and metres and reopen it", async ({ page }) => {
  await startWith(page, ["Treadmill Run"]);
  const row = card(page, "Treadmill Run")
    .getByRole("group", { name: /^Set / })
    .first();
  const done = row.getByRole("button", { name: en.log.done });
  for (const [name, value] of [
    ["Duration", "90"],
    ["Distance", "400"],
  ] as const) {
    await expect(done).toBeDisabled();
    await row.getByRole("button", { name: new RegExp("^" + name) }).click();
    const input = row.getByRole("textbox");
    await input.fill(value);
    await input.press("Enter");
  }
  await done.click();
  await expect(done).toHaveAttribute("aria-pressed", "true");
  await surface(page).getByRole("button", { name: en.workout.finish }).click();
  await expect(
    page.getByRole("region", { name: en.history.summary.title }),
  ).toContainText("1:30 · 400 m");
  const run = CATALOG_BY_SLUG.get("run-treadmill");
  if (!run) throw Error("Missing run");
  await openDiary(page, "/exercises/" + run.id);
  await expect(page.getByText(/1:30 · 400 m/)).toBeVisible();
});
test("favorites survive a reload and filter the library", async ({ page }) => {
  await openDiary(page, "/exercises");
  await page.getByRole("searchbox").fill("hip thrust");
  await page
    .getByRole("button", { name: "Favorite Barbell Hip Thrust", exact: true })
    .click();
  await choose(
    page.getByRole("combobox", { name: en.shortcuts.view }),
    en.shortcuts.favorites,
  );
  await expect(
    page.getByRole("button", {
      name: "Favorite Barbell Hip Thrust",
      pressed: true,
    }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", {
      name: "Favorite Barbell Hip Thrust",
      pressed: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Resistance band hip thrust/ }),
  ).toHaveCount(0);
});

test("clearing saved videos keeps stills and the workout", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Chromium service workers");
  await startWith(page, [BENCH]);
  const media = bench.media;
  if (!media) throw Error("Missing file");
  await page.evaluate(async (url) => {
    const cache = await caches.open("exercise-videos");
    await cache.add(url);
    await (
      await caches.open("exercise-stills")
    ).put("/media/exercises/test.webp", new Response("still"));
  }, "/media/exercises/" + media.video);
  await openDiary(page, "/settings");
  await page.getByRole("button", { name: en.mediaStorage.clear }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: en.mediaStorage.clear })
    .click();
  await expect(page.getByText(/^0 of .* saved offline/)).toBeVisible();
  expect(
    await page.evaluate(async () =>
      Boolean(await caches.match("/media/exercises/test.webp")),
    ),
  ).toBe(true);
  await openDiary(page, "/workout");
  await page.getByRole("button", { name: en.workout.open }).click();
  await expect(card(page, BENCH)).toBeVisible();
});

test("a fresh web diary fills the thumbnail cache from packs", async ({
  page,
  context,
  browserName,
}) => {
  const requested: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/media/exercises/")) requested.push(path);
  });
  await openDiary(page, "/workout");
  const paths = [
    ...new Set(
      CATALOG.flatMap((e) =>
        e.media && isLoggable(e.tracking)
          ? ["/media/exercises/" + e.media.still]
          : [],
      ),
    ),
  ];
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const cache = await caches.open("exercise-stills");
          return (await cache.keys()).length;
        }),
      { timeout: 25000 },
    )
    .toBe(paths.length);
  expect(requested.filter((path) => path.endsWith(".bin"))).toHaveLength(8);
  expect(requested.filter((path) => path.endsWith(".webp"))).toHaveLength(0);
  const sample = paths[Math.floor(paths.length / 2)];
  if (!sample) throw Error("No thumbnail");
  if (browserName === "chromium") {
    await page.waitForFunction(
      () => navigator.serviceWorker.controller !== null,
    );
    await context.setOffline(true);
  }
  const width = await page.evaluate(
    async ({ sample, offline }) => {
      const response = offline
        ? await fetch(sample)
        : await caches.match(sample);
      if (!response) throw Error("Missing thumbnail");
      const image = new Image();
      image.src = URL.createObjectURL(await response.blob());
      try {
        await image.decode();
        return image.naturalWidth;
      } finally {
        URL.revokeObjectURL(image.src);
      }
    },
    { sample, offline: browserName === "chromium" },
  );
  expect(width).toBeGreaterThan(0);
});
