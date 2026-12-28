import { readFile } from "node:fs/promises";
import { expect, test, type Download, type Page } from "@playwright/test";
import en from "../src/i18n/en.json" with { type: "json" };
import {
  choose,
  openDiary,
  BENCH,
  logFirstSet,
  overflowsIn,
  startWith,
  surface,
} from "./helpers.ts";

const data = (page: Page) => page.getByRole("group", { name: en.data.title });

async function logWorkout(page: Page) {
  await startWith(page, [BENCH]);
  await logFirstSet(page, BENCH, "60", "8");
  await surface(page).getByRole("button", { name: en.workout.finish }).click();
  await expect(
    page.getByRole("region", { name: en.history.summary.title }),
  ).toBeVisible();
}

async function openSettings(page: Page) {
  await page
    .getByRole("navigation", { name: en.nav.label })
    .getByRole("link", { name: en.nav.settings })
    .click();
  await expect(data(page)).toBeVisible();
}

/** Clicks a button that downloads a file and returns it with its text. */
async function download(page: Page, name: string) {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    data(page).getByRole("button", { name, exact: true }).click(),
  ]);
  if (name === en.data.backup) {
    await page.getByRole("button", { name: en.data.checkBackup.saved }).click();
  }
  return { file, text: await readFile(await file.path(), "utf8") };
}

async function importFile(page: Page, file: Download) {
  await data(page)
    .getByLabel(en.data.chooseFile)
    .setInputFiles(await file.path());
}

test("back up, then merging the same backup changes nothing", async ({
  page,
}) => {
  await logWorkout(page);
  await openSettings(page);
  await expect(data(page)).toContainText(en.data.noBackup);
  const { file, text } = await download(page, en.data.backup);
  expect(file.suggestedFilename()).toMatch(/^reptile-\d{4}-\d{2}-\d{2}\.json$/);
  const backup = JSON.parse(text) as {
    format_version: number;
    data: { workouts: unknown[]; sets: unknown[] };
  };
  expect(backup.format_version).toBe(4);
  expect(backup.data.workouts).toHaveLength(1);
  await expect(data(page)).toContainText("Last backup:");

  await importFile(page, file);
  const dialog = page.getByRole("dialog", { name: en.data.importTitle });
  await expect(dialog).toContainText(
    "This backup has 1 workout, 0 plans, 0 routines, 0 custom exercises.",
  );
  await dialog.getByRole("button", { name: en.data.merge }).click();
  await expect(data(page)).toContainText(
    "Done. This phone now has 1 workout, 0 plans, 0 routines, 0 custom exercises.",
  );
  await page
    .getByRole("navigation", { name: en.nav.label })
    .getByRole("link", { name: en.nav.history })
    .click();
  await expect(
    page.getByRole("link", { name: /Barbell Bench Press/ }),
  ).toHaveCount(1);
});

test("a backup moves to an empty phone", async ({ page, browser }, info) => {
  await logWorkout(page);
  await openSettings(page);
  const { file } = await download(page, en.data.backup);

  const fresh = await browser.newContext({ baseURL: info.project.use.baseURL });
  const other = await fresh.newPage();
  await openDiary(other, "/settings");
  await importFile(other, file);
  await expect(data(other)).toContainText(
    "Done. This phone now has 1 workout, 0 plans, 0 routines, 0 custom exercises.",
  );
  await expect(other.getByRole("dialog")).toHaveCount(0);
  await openDiary(other, "/history");
  await expect(other.getByText(BENCH).first()).toBeVisible();
  await fresh.close();
});

test("export CSV downloads one row per set", async ({ page }) => {
  await logWorkout(page);
  await openSettings(page);
  const { file, text } = await download(page, en.data.csv);
  expect(file.suggestedFilename()).toMatch(/^reptile-sets-.*\.csv$/);
  const lines = text
    .replace(/^\uFEFF/, "")
    .trim()
    .split("\r\n");
  expect(lines[0]).toBe(
    "date,workout,exercise,set,set_type,weight,unit,reps,rir,workout_note,exercise_note,duration_sec,distance_m",
  );
  expect(lines).toHaveLength(2);
  expect(lines[1]).toContain(",Barbell Bench Press,1,working,60,kg,8,");
});

test("Your data and the import dialog fit 360 px at 200% text", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await logWorkout(page);
  await openSettings(page);
  const { file } = await download(page, en.data.backup);
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  await data(page).scrollIntoViewIfNeeded();
  expect(await overflowsIn(page, "fieldset:last-of-type")).toBe(false);
  await importFile(page, file);
  const dialog = page.getByRole("dialog", { name: en.data.importTitle });
  await expect(dialog).toBeVisible();
  expect(await overflowsIn(page, '[role="dialog"]')).toBe(false);
  await dialog.getByRole("button", { name: en.data.replace }).click();
  await expect(
    page.getByRole("dialog", { name: en.data.replaceTitle }),
  ).toBeVisible();
  expect(await overflowsIn(page, '[role="dialog"]')).toBe(false);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
});

test("failed replacement reloads the durable diary after a quota error", async ({
  page,
}) => {
  await openDiary(page, "/settings");
  const empty = await download(page, en.data.backup);
  await logWorkout(page);
  await openSettings(page);
  await importFile(page, empty.file);
  await page
    .getByRole("button", { name: en.data.replace, exact: true })
    .click();
  await Promise.all([
    page.waitForEvent("download"),
    page
      .getByRole("dialog", { name: en.data.replaceTitle })
      .getByRole("button", { name: en.data.replaceConfirm })
      .click(),
  ]);
  const proceed = page.getByRole("button", {
    name: en.data.copyCheck.continue,
  });
  await expect(proceed).toBeVisible();
  // Only this document fails. Reloading restores the real IndexedDB API.
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException("Storage full", "QuotaExceededError");
    };
  });
  await proceed.click();
  await expect(page.getByText(en.boot.writeFailed)).toBeVisible();
  await page.getByRole("button", { name: en.boot.reloadApp }).click();
  await expect(data(page)).toBeVisible();
  const recovered = await download(page, en.data.csv);
  expect(recovered.text).toContain(",Barbell Bench Press,1,working,60,kg,8,");
});

test("clearing deleted data requires confirmation and leaves a readable marker", async ({
  page,
}) => {
  await logWorkout(page);
  await page
    .getByRole("region", { name: en.history.summary.title })
    .getByRole("button", { name: en.history.actions })
    .click();
  await page.getByRole("menuitem", { name: en.history.delete.action }).click();
  await page
    .getByRole("button", { name: en.history.delete.confirm, exact: true })
    .click();
  await expect(page.getByText(en.history.empty.title)).toBeVisible();
  await openSettings(page);
  await page.setViewportSize({ width: 360, height: 720 });
  await page.addStyleTag({ content: "html {font-size:200% !important}" });
  const clear = data(page).getByRole("button", { name: en.data.purge.open });
  await clear.click();
  const confirm = page.getByRole("dialog", { name: en.data.purge.title });
  await expect(confirm).toContainText("1 workout");
  await expect(
    confirm.getByRole("button", { name: en.data.cancel }),
  ).toBeFocused();
  expect(await overflowsIn(page, '[role="dialog"]')).toBe(false);
  await page.keyboard.press("Escape");
  await clear.click();
  await confirm.getByRole("button", { name: en.data.purge.confirm }).click();
  await expect(data(page)).toContainText(en.data.purge.done);
  await page.reload();
  await clear.click();
  await expect(data(page)).toContainText(en.data.purge.empty);
  const { text } = await download(page, en.data.backup);
  const backup = JSON.parse(text) as { data: { sets: unknown[] } };
  expect(backup.data.sets).toContainEqual(
    expect.objectContaining({
      weight_value: null,
      reps: null,
      deleted_at: expect.any(String),
    }),
  );
});

test("Hevy CSV saves a safety copy, persists sets and skips repeated workouts", async ({
  page,
}) => {
  await openDiary(page, "/settings");
  const file = {
    name: "hevy.csv",
    mimeType: "text/csv",
    buffer:
      Buffer.from(`title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_kg,reps,distance_km,duration_seconds,rpe
Upper,"8 Jan 2025, 09:00","8 Jan 2025, 09:45",Morning,Bench Press (Barbell),,Steady,0,normal,70,8,,0,`),
  };
  await data(page).getByLabel(en.data.chooseFile).setInputFiles(file);
  const dialog = page.getByRole("dialog", { name: "Review Hevy import" });
  await expect(dialog).toContainText(BENCH);
  const [copy] = await Promise.all([
    page.waitForEvent("download"),
    dialog.getByRole("button", { name: /Import workouts/ }).click(),
  ]);
  expect(copy.suggestedFilename()).toContain("reptile-before-import-");
  await page.getByRole("button", { name: en.csvImport.continue }).click();
  await expect(data(page)).toContainText("Workouts imported · 1");
  await page.reload();
  const { text } = await download(page, en.data.backup);
  expect(JSON.parse(text)).toMatchObject({
    data: {
      workouts: [
        { title: "Upper", notes: "Morning", local_date: "2025-01-08" },
      ],
      sets: [{ weight_value: 70, reps: 8 }],
    },
  });
  await data(page).getByLabel(en.data.chooseFile).setInputFiles(file);
  await expect(dialog).toContainText("New workouts · 0");
  await expect(
    dialog.getByRole("button", { name: /Import workouts/ }),
  ).toHaveCount(0);
});

test("Strong CSV asks for missing units and lets the user map a lift", async ({
  page,
}) => {
  await openDiary(page, "/settings");
  await data(page)
    .getByLabel(en.data.chooseFile)
    .setInputFiles({
      name: "strong.csv",
      mimeType: "text/csv",
      buffer:
        Buffer.from(`Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE
2025-01-03 14:30:00,A,50m,My press,1,135,6,0,0,"Slow, steady",Good,
2025-01-03 14:30:00,A,50m,My press,2,error,8,0,0,,,`),
    });
  const dialog = page.getByRole("dialog", { name: "Review Strong import" });
  await expect(dialog.getByRole("alert")).toContainText("Invalid rows");
  const confirm = dialog.getByRole("button", { name: /Import workouts/ });
  await expect(confirm).toBeDisabled();
  await choose(dialog.getByRole("combobox"), "lb");
  await dialog.getByRole("button", { name: /My press/ }).click();
  const match = page.getByRole("dialog", { name: "My press" });
  await match.getByRole("searchbox").fill(BENCH);
  await match.getByRole("button", { name: BENCH, exact: true }).click();
  const [copy] = await Promise.all([
    page.waitForEvent("download"),
    confirm.click(),
  ]);
  expect(copy.suggestedFilename()).toContain("before-import");
  await page.getByRole("button", { name: en.csvImport.continue }).click();
  await expect(data(page)).toContainText("Workouts imported · 1");
  const { text } = await download(page, en.data.backup);
  expect(JSON.parse(text)).toMatchObject({
    data: {
      workout_exercises: [{ notes: "Slow, steady" }],
      sets: [{ weight_unit: "lb", weight_value: 135, reps: 6 }],
    },
  });
});
