import { CATALOG, CATALOG_BY_SLUG } from "@reptile/exercise-data";
import { expect, test } from "@playwright/test";
import { BENCH, openDiary } from "./helpers.ts";
import en from "../src/i18n/en.json" with { type: "json" };

// Simulate the Nginx provider marker with public fixtures. No licensed files
// or external host are needed to exercise a version change in an open tab.
test.use({ serviceWorkers: "block" });
test("hosted guidance and videos refresh together without a new client", async ({
  page,
}) => {
  const bench = CATALOG_BY_SLUG.get("barbell-bench-press");
  if (!bench?.media) throw Error("missing bench press");
  const media = bench.media;
  const path = "/exercises/" + bench.id;
  await page.route("**" + path, async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      "</head>",
      '<meta name="reptile-media" content="movekit"></head>',
    );
    await route.fulfill({ response, body });
  });
  let version = "a".repeat(24);
  await page.route("**/api/v1/exercises/media/manifest", async (route) => {
    const clip = {
      video: version + ".mp4",
      still: version + ".webp",
      videoBytes: media.videoBytes,
      stillBytes: 100,
    };
    await route.fulfill({
      json: {
        schema: 1,
        version,
        clips: Object.fromEntries(CATALOG.map((e) => [e.id, clip])),
        guidance: { en: version + ".json", it: version + ".json" },
      },
    });
  });
  await page.route("**/media/exercises/movekit/*", (route) => {
    const file = route.request().url().endsWith(".mp4")
      ? media.video
      : media.still;
    return route.continue({
      url: new URL("/media/exercises/" + file, route.request().url()).href,
    });
  });
  await page.route("**/api/v1/exercises/guidance/*", async (route) => {
    const rows = (label: string) =>
      Object.fromEntries(CATALOG.map((e) => [e.id, [label + version]]));
    await route.fulfill({
      json: { instructions: rows("steps"), mistakes: rows("tips") },
    });
  });
  await openDiary(page, path);
  await page.getByRole("button", { name: "How to do " + BENCH }).click();
  const sheet = page.getByRole("dialog", { name: BENCH, exact: true });
  for (const letter of ["a", "b"]) {
    version = letter.repeat(24);
    if (letter === "b")
      await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(sheet.getByText("steps" + version)).toBeVisible();
    await expect(sheet.locator("video")).toHaveAttribute(
      "src",
      "/media/exercises/movekit/" + version + ".mp4",
    );
    await sheet.getByText(en.howTo.mistakes).click();
    await expect(sheet.getByText("tips" + version)).toBeVisible();
  }
});
