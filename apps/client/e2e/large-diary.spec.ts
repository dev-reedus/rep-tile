import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import type { ExportFile } from "../src/features/data/format.ts";
import en from "../src/i18n/en.json" with { type: "json" };
import {
  openDiary,
  BENCH,
  firstSet,
  logFirstSet,
  startWith,
  surface,
} from "./helpers.ts";

function expand(file: ExportFile) {
  const { workouts, workout_exercises: entries, sets } = file.data;
  const [w] = workouts,
    [entry] = entries,
    [set] = sets;
  if (!w || !entry || !set) throw new Error("Missing sample workout");
  workouts.length = entries.length = sets.length = 0;
  for (let i = 1; i <= 2000; i++) {
    const id = randomUUID(),
      entryId = randomUUID();
    const time = Date.now() - i * 86400000;
    const started_at = new Date(time).toISOString();
    workouts.push({
      ...w,
      id,
      started_at,
      local_date: started_at.slice(0, 10),
      ended_at: new Date(time + 3600000).toISOString(),
    });
    entries.push({ ...entry, id: entryId, workout_id: id });
    for (let position = 0; position < 10; position++) {
      sets.push({
        ...set,
        id: randomUUID(),
        workout_exercise_id: entryId,
        position,
        completed_at: new Date(time + (position + 1) * 60000).toISOString(),
      });
    }
  }
  return Buffer.from(JSON.stringify(file));
}

// Opt in with REPTILE_BENCH=1. These are elapsed times, with no speed assertions.
if (process.env.REPTILE_BENCH === "1")
  test("large diary timings", async ({ page, browser }, info) => {
    test.setTimeout(120000);
    const sample = await browser.newPage({ baseURL: info.project.use.baseURL });
    await startWith(sample, [BENCH]);
    await logFirstSet(sample, BENCH, "60", "8");
    await surface(sample)
      .getByRole("button", { name: en.workout.finish })
      .click();
    await expect(
      sample.getByRole("region", { name: en.history.summary.title }),
    ).toBeVisible();
    await openDiary(sample, "/settings");
    const [download] = await Promise.all([
      sample.waitForEvent("download"),
      sample.getByRole("button", { name: en.data.backup, exact: true }).click(),
    ]);
    const buffer = expand(
      JSON.parse(await readFile(await download.path(), "utf8")) as ExportFile,
    );
    await sample.close();
    const timings: Record<string, number> = { bytes: buffer.length };
    const measure = async (label: string, fn: () => Promise<void>) => {
      const begin = performance.now();
      await fn();
      timings[label] = Math.round(performance.now() - begin);
    };
    await openDiary(page, "/settings");
    await page.getByLabel(en.data.chooseFile).setInputFiles({
      name: "large.json",
      mimeType: "application/json",
      buffer,
    });
    await expect(page.getByText(/^Done. This phone now has/)).toBeVisible({
      timeout: 60000,
    });
    await measure("startup", async () => {
      await openDiary(page, "/workout");
      await page.getByRole("button", { name: en.workout.start }).waitFor();
    });
    const nav = page.getByRole("navigation", { name: en.nav.label });
    await measure("history", async () => {
      await nav.getByRole("link", { name: en.nav.history }).click();
      await page
        .getByRole("list", { name: en.history.listLabel })
        .getByRole("link")
        .first()
        .waitFor();
    });
    await nav.getByRole("link", { name: en.nav.exercises }).click();
    const bench = page
      .getByRole("list", { name: en.exercises.title })
      .getByRole("link", { name: new RegExp("^" + BENCH) });
    await bench.waitFor();
    await measure("chart", async () => {
      await bench.click();
      await page.getByRole("figure", { name: /^e1RM/ }).waitFor();
    });
    await nav.getByRole("link", { name: en.nav.settings }).click();
    for (const name of [en.data.csv, en.data.backup]) {
      const button = page.getByRole("button", { name, exact: true });
      await button.waitFor();
      await measure(name, async () => {
        const [d] = await Promise.all([
          page.waitForEvent("download"),
          button.click(),
        ]);
        await d.path();
      });
    }
    await startWith(page, [BENCH]);
    const done = firstSet(page, BENCH).getByRole("button", {
      name: en.log.done,
    });
    await done.waitFor();
    timings.save = await done.evaluate(
      (button) =>
        new Promise<number>((resolve) => {
          if (!(button instanceof HTMLButtonElement))
            throw new Error("Missing set button");
          // eslint-disable-next-line @typescript-eslint/unbound-method -- invoked with the receiving store via call below.
          const original = IDBObjectStore.prototype.put;
          const begin = performance.now();
          IDBObjectStore.prototype.put = function (
            value: unknown,
            key?: IDBValidKey,
          ) {
            const result = original.call(this, value, key);
            this.transaction.addEventListener(
              "complete",
              () => {
                resolve(Math.round(performance.now() - begin));
              },
              { once: true },
            );
            IDBObjectStore.prototype.put = original;
            return result;
          };
          button.click();
        }),
    );
    await expect(done).toHaveAttribute("aria-pressed", "true");
    console.log(browser.version(), timings);
  });
