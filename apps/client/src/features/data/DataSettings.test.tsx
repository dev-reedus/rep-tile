// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DbContext } from "../../db/context.ts";
import { insertRow, listRows } from "../../db/repository.ts";
import { getSetting, setSetting } from "../../db/settings.ts";
import { addExercise, addWorkout, testContext } from "../../db/test/helpers.ts";
import en from "../../i18n/en.json";
import { initI18n } from "../../i18n/i18n.ts";
import type { Files, OutFile } from "../../platform/files.ts";
import { chooseOption } from "../../test/chooseOption.ts";
import { renderApp } from "../../test/renderApp.tsx";
import { buildExport } from "./exportJson.ts";
import type { ExportFile } from "./format.ts";

beforeEach(async () => {
  await initI18n("en");
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function fakeFiles(
  share: "shared" | "cancelled" = "shared",
  keepsIn: "documents" | "downloads" = "documents",
) {
  const order: string[] = [];
  const shared: OutFile[] = [];
  const kept: OutFile[] = [];
  const files: Files = {
    keepsIn,
    share: vi.fn((f: OutFile) => {
      shared.push(f);
      order.push("share");
      return Promise.resolve(share);
    }),
    keep: vi.fn((f: OutFile) => {
      kept.push(f);
      order.push("keep");
      return Promise.resolve(keepsIn);
    }),
  };
  return { files, shared, kept, order };
}

const section = () => screen.findByRole("group", { name: en.data.title });

/** A backup holding two workouts and a routine. */
async function backupFile(): Promise<File> {
  const other = await testContext();
  await addWorkout(other);
  await addWorkout(other);
  await insertRow(other, "routines", {
    name: "Push",
    notes: null,
    position: 0,
  });
  return new File([JSON.stringify(await buildExport(other))], "backup.json", {
    type: "application/json",
  });
}

async function choose(file: File) {
  const input = await screen.findByLabelText<HTMLInputElement>(
    en.data.chooseFile,
  );
  await userEvent.upload(input, file);
}

const liveWorkouts = async (ctx: DbContext) =>
  (await listRows(ctx, "workouts")).length;

describe("Your data in Settings", () => {
  it.each([
    [en.data.backup, en.data.backingUp],
    [en.data.csv, en.data.exportingCsv],
  ])(
    "shows progress for %s until the share sheet closes",
    async (label, pending) => {
      const { files } = fakeFiles();
      let cancel!: () => void;
      files.share = () =>
        new Promise((resolve) => {
          cancel = () => {
            resolve("cancelled");
          };
        });
      await renderApp("/settings", { files });
      const group = within(await section());
      await userEvent.click(group.getByRole("button", { name: label }));
      expect(await group.findByText(pending)).toBeVisible();
      expect(
        group.getByRole("button", { name: en.data.import }),
      ).toBeDisabled();
      await waitFor(() => {
        expect(cancel).toBeDefined();
      });
      cancel();
      await waitFor(() => {
        expect(group.getByRole("button", { name: label })).toBeEnabled();
      });
      expect(group.queryByText(pending)).toBeNull();
    },
  );

  it("clears the import indicator when the file is invalid", async () => {
    await renderApp("/settings");
    const file = await backupFile();
    let finish!: (text: string) => void;
    const pending = new Promise<string>((resolve) => {
      finish = resolve;
    });
    file.text = () => pending;
    await choose(file);
    expect(await screen.findByText(en.data.importing)).toBeVisible();
    finish("invalid");
    expect(await screen.findByText(en.data.errors.notBackup)).toBeVisible();
    expect(screen.queryByText(en.data.importing)).toBeNull();
  });

  it("does not share or mark an unreadable backup as saved", async () => {
    const ctx = await testContext();
    await addWorkout(ctx, { ended_at: null });
    await addWorkout(ctx, { ended_at: null });
    const { files, shared } = fakeFiles();
    await renderApp("/settings", { ctx, files });
    const group = within(await section());
    await userEvent.click(group.getByRole("button", { name: en.data.backup }));
    expect(await group.findByText(en.data.failed)).toBeVisible();
    expect(shared).toHaveLength(0);
    expect(await getSetting(ctx, "last_backup_at")).toBeNull();
  });

  it("reports skipped preferences after importing a readable diary", async () => {
    const other = await testContext();
    await addWorkout(other);
    await setSetting(other, "theme", "unknown");
    const { ctx } = await renderApp("/settings");
    await choose(
      new File([JSON.stringify(await buildExport(other))], "backup.json"),
    );
    expect(await screen.findByText(/skipped 1 invalid setting/i)).toBeVisible();
    expect(await liveWorkouts(ctx)).toBe(1);
  });

  it("back up now shares the JSON and records the time", async () => {
    const { files, shared } = fakeFiles();
    const { ctx } = await renderApp("/settings", { files });
    const group = await section();
    expect(await within(group).findByText(en.data.noBackup)).toBeTruthy();
    await userEvent.click(
      within(group).getByRole("button", { name: en.data.backup }),
    );
    await waitFor(() => {
      expect(shared).toHaveLength(1);
    });
    expect(shared[0]?.name).toMatch(/^reptile-\d{4}-\d{2}-\d{2}\.json$/);
    expect(shared[0]?.mime).toBe("application/json");
    expect(JSON.parse(shared[0]?.text ?? "")).toMatchObject({ app: "reptile" });
    await waitFor(async () => {
      expect(await getSetting(ctx, "last_backup_at")).not.toBe(null);
    });
    expect(await within(group).findByText(/^Last backup:/)).toBeTruthy();
  });

  it("a cancelled share sheet is not a backup", async () => {
    const { files, shared } = fakeFiles("cancelled");
    const { ctx } = await renderApp("/settings", { files });
    const group = await section();
    await userEvent.click(
      within(group).getByRole("button", { name: en.data.backup }),
    );
    await waitFor(() => {
      expect(shared).toHaveLength(1);
    });
    expect(await getSetting(ctx, "last_backup_at")).toBe(null);
  });

  it("export CSV shares the CSV without counting as a backup", async () => {
    const { files, shared } = fakeFiles();
    const { ctx } = await renderApp("/settings", { files });
    const group = await section();
    await userEvent.click(
      within(group).getByRole("button", { name: en.data.csv }),
    );
    await waitFor(() => {
      expect(shared).toHaveLength(1);
    });
    expect(shared[0]?.name).toMatch(/^reptile-sets-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(shared[0]?.mime).toBe("text/csv");
    expect(shared[0]?.text).toContain("date,workout,exercise");
    expect(await getSetting(ctx, "last_backup_at")).toBe(null);
  });

  it("info buttons say what each file holds", async () => {
    await renderApp("/settings", { files: fakeFiles().files });
    const group = await section();
    for (const [about, text] of [
      [en.data.aboutBackup, en.data.backupInfo],
      [en.data.aboutCsv, en.data.csvInfo],
    ] as const) {
      await userEvent.click(within(group).getByRole("button", { name: about }));
      const dialog = await screen.findByRole("dialog");
      expect(within(dialog).getByText(text)).toBeTruthy();
      await userEvent.keyboard("{Escape}");
      await waitFor(() => {
        expect(screen.queryByRole("dialog")).toBe(null);
      });
    }
  });

  it("import on an empty phone goes straight in", async () => {
    await renderApp("/settings", { files: fakeFiles().files });
    await choose(await backupFile());
    expect(
      await screen.findByText(
        "Done. This phone now has 2 workouts, 0 plans, 1 routine, 0 custom exercises.",
      ),
    ).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBe(null);
  });

  it("import on a phone with data asks: merge", async () => {
    const ctx = await testContext();
    await addWorkout(ctx);
    await renderApp("/settings", { ctx, files: fakeFiles().files });
    await choose(await backupFile());
    const dialog = await screen.findByRole("dialog", {
      name: en.data.importTitle,
    });
    expect(
      within(dialog).getByText(
        "This backup has 2 workouts, 0 plans, 1 routine, 0 custom exercises.",
      ),
    ).toBeTruthy();
    await userEvent.click(
      within(dialog).getByRole("button", { name: en.data.merge }),
    );
    expect(
      await screen.findByText(/^Done\. This phone now has 3 workouts/),
    ).toBeTruthy();
    expect(await liveWorkouts(ctx)).toBe(3);
  });

  it("import on a phone with data asks: replace keeps a safety copy first", async () => {
    const ctx = await testContext();
    await addWorkout(ctx);
    const { files, kept, order } = fakeFiles();
    await renderApp("/settings", { ctx, files });
    await choose(await backupFile());
    const dialog = await screen.findByRole("dialog", {
      name: en.data.importTitle,
    });
    await userEvent.click(
      within(dialog).getByRole("button", { name: en.data.replace }),
    );
    const confirm = await screen.findByRole("dialog", {
      name: en.data.replaceTitle,
    });
    expect(
      within(confirm).getByText(en.data.replaceBodyDocuments),
    ).toBeTruthy();
    expect(confirm).toHaveTextContent(/language, theme and plate/i);
    expect(kept).toHaveLength(0);
    await userEvent.click(
      within(confirm).getByRole("button", { name: en.data.replaceConfirm }),
    );
    expect(
      await screen.findByText(/^Done\. This phone now has 2 workouts/),
    ).toBeTruthy();
    expect(order).toEqual(["keep"]);
    expect(kept[0]?.name).toMatch(/^reptile-before-replace-.*\.json$/);
    const safety = JSON.parse(kept[0]?.text ?? "") as ExportFile;
    expect(safety.data.workouts).toHaveLength(1);
    expect(await liveWorkouts(ctx)).toBe(2);
  });

  it("on the web, replace waits until the downloaded copy is confirmed", async () => {
    const ctx = await testContext();
    await addWorkout(ctx);
    const { files, kept } = fakeFiles("shared", "downloads");
    await renderApp("/settings", { ctx, files });
    for (const go of [false, true]) {
      await choose(await backupFile());
      await userEvent.click(
        await screen.findByRole("button", { name: en.data.replace }),
      );
      const confirm = await screen.findByRole("dialog", {
        name: en.data.replaceTitle,
      });
      expect(
        within(confirm).getByText(en.data.replaceBodyDownloads),
      ).toBeTruthy();
      expect(confirm).toHaveTextContent(/language, theme and plate/i);
      await userEvent.click(
        within(confirm).getByRole("button", { name: en.data.replaceConfirm }),
      );
      const check = await screen.findByRole("dialog", {
        name: en.data.copyCheck.title,
      });
      expect(check).toHaveTextContent(kept.at(-1)?.name ?? "missing");
      expect(await liveWorkouts(ctx)).toBe(1);
      await userEvent.click(
        within(check).getByRole("button", {
          name: go ? en.data.copyCheck.continue : en.data.cancel,
        }),
      );
      await waitFor(() => {
        expect(screen.queryByRole("dialog")).toBe(null);
      });
      if (!go) expect(await liveWorkouts(ctx)).toBe(1);
    }
    expect(
      await screen.findByText(/^Done\. This phone now has 2 workouts/),
    ).toBeTruthy();
    expect(await liveWorkouts(ctx)).toBe(2);
  });

  it("no safety copy, no replace", async () => {
    const ctx = await testContext();
    await addWorkout(ctx);
    const { files } = fakeFiles();
    files.keep = () => Promise.reject(new Error("disk full"));
    await renderApp("/settings", { ctx, files });
    await choose(await backupFile());
    await userEvent.click(
      await screen.findByRole("button", { name: en.data.replace }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: en.data.replaceConfirm }),
    );
    expect(await screen.findByText(en.data.safetyFailed)).toBeTruthy();
    expect(await liveWorkouts(ctx)).toBe(1);
  });

  it("allows Replace with a recoverable clock rollback in the safety copy", async () => {
    const ctx = await testContext();
    await addWorkout(ctx, { ended_at: "2020-01-01T10:00:00.000Z" });
    const { files, kept } = fakeFiles();
    await renderApp("/settings", { ctx, files });
    await choose(await backupFile());
    await userEvent.click(
      await screen.findByRole("button", { name: en.data.replace }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: en.data.replaceConfirm }),
    );
    expect(
      await screen.findByText(/^Done. This phone now has 2 workouts/),
    ).toBeTruthy();
    expect(kept).toHaveLength(1);
  });

  it("refuses replacement if the safety copy fails import validation", async () => {
    const ctx = await testContext();
    const before = await addWorkout(ctx);
    await setSetting(ctx, "theme", "dark");
    await ctx.db.run(
      "UPDATE settings SET key = 'language' WHERE key = 'theme'",
    );
    const { files, kept } = fakeFiles();
    await renderApp("/settings", { ctx, files });
    await choose(await backupFile());
    await userEvent.click(
      await screen.findByRole("button", { name: en.data.replace }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: en.data.replaceConfirm }),
    );
    expect(await screen.findByText(en.data.safetyFailed)).toBeTruthy();
    expect(kept).toHaveLength(0);
    expect((await listRows(ctx, "workouts")).map((w) => w.id)).toEqual([
      before.id,
    ]);
  });

  it("checks large file size before reading and lets users cancel or proceed", async () => {
    const ctx = await testContext();
    await addWorkout(ctx);
    await renderApp("/settings", { ctx, files: fakeFiles().files });
    const file = await backupFile();
    Object.defineProperty(file, "size", { value: 32 * 1024 * 1024 + 1 });
    const read = vi.spyOn(file, "text");
    await choose(file);
    const dialog = await screen.findByRole("dialog", {
      name: en.data.large.title,
    });
    await userEvent.click(
      within(dialog).getByRole("button", { name: en.data.cancel }),
    );
    expect(read).not.toHaveBeenCalled();
    await choose(file);
    await userEvent.click(
      await screen.findByRole("button", { name: en.data.large.continue }),
    );
    await screen.findByRole("dialog", { name: en.data.importTitle });
    expect(read).toHaveBeenCalledTimes(1);
    expect(await liveWorkouts(ctx)).toBe(1);
  });

  it("bad files change nothing", async () => {
    const ctx = await testContext();
    await addWorkout(ctx);
    await renderApp("/settings", { ctx, files: fakeFiles().files });
    await choose(
      new File(["hello"], "damaged.json", { type: "application/json" }),
    );
    expect(await screen.findByText(en.data.errors.notBackup)).toBeTruthy();
    const newer = JSON.stringify({
      ...(await buildExport(ctx)),
      format_version: 5,
    });
    await choose(new File([newer], "new.json", { type: "application/json" }));
    expect(await screen.findByText(en.data.errors.newer)).toBeTruthy();
    expect(await liveWorkouts(ctx)).toBe(1);
  });

  it("the same message is announced again", async () => {
    const ctx = await testContext();
    await addWorkout(ctx, { ended_at: null });
    await renderApp("/settings", { ctx, files: fakeFiles().files });
    const group = await section();
    // The live region exists (and is empty) before anything is said.
    const status = within(group).getByRole("status");
    expect(status.textContent).toBe("");
    const importButton = within(group).getByRole("button", {
      name: en.data.import,
    });
    await userEvent.click(importButton);
    const first = await within(status).findByText(en.data.errors.workout);
    await userEvent.click(importButton);
    await waitFor(() => {
      expect(within(status).getByText(en.data.errors.workout)).not.toBe(first);
    });
  });

  it("the picker shows every file (other apps label backups loosely)", async () => {
    await renderApp("/settings", { files: fakeFiles().files });
    const input = await screen.findByLabelText(en.data.chooseFile);
    expect(input.hasAttribute("accept")).toBe(false);
  });

  it("import is blocked during a workout", async () => {
    const ctx = await testContext();
    await addWorkout(ctx, { ended_at: null });
    const click = vi.spyOn(HTMLInputElement.prototype, "click");
    await renderApp("/settings", { ctx, files: fakeFiles().files });
    const group = await section();
    await userEvent.click(
      within(group).getByRole("button", { name: en.data.import }),
    );
    expect(await screen.findByText(en.data.errors.workout)).toBeTruthy();
    expect(click).not.toHaveBeenCalled();
  });
});

it("reviews a Strong file, requires units and mapping, then waits for the safety download", async () => {
  const ctx = await testContext();
  await addExercise(ctx, { name: "Curl", is_custom: true, source: "user" });
  const { files, kept } = fakeFiles("shared", "downloads");
  await renderApp("/settings", { ctx, files });
  const file = new File(
    [
      "Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps\n2025-03-01 08:15:00,Push,40m,My curl,1,25,10",
    ],
    "strong.csv",
    { type: "text/csv" },
  );
  await choose(file);
  const review = await screen.findByRole("dialog", {
    name: "Review Strong import",
  });
  expect(
    within(review).getByRole("button", { name: /Import workouts/ }),
  ).toBeDisabled();
  await chooseOption(within(review).getByRole("combobox"), "lb");
  await userEvent.click(
    within(review).getByRole("button", { name: /My curl/ }),
  );
  await userEvent.click(await screen.findByRole("button", { name: "Curl" }));
  await userEvent.click(
    await screen.findByRole("button", { name: /Import workouts/ }),
  );
  await screen.findByRole("dialog", { name: en.data.copyCheck.title });
  expect(kept[0]?.name).toMatch(/^reptile-before-import-/);
  expect(await liveWorkouts(ctx)).toBe(0);
  await userEvent.click(
    screen.getByRole("button", { name: en.csvImport.continue }),
  );
  expect(await screen.findByText(/Workouts imported/)).toBeVisible();
  expect(await listRows(ctx, "sets")).toMatchObject([
    { weight_unit: "lb", weight_value: 25 },
  ]);
});
