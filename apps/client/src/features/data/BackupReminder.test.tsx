// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as settings from "../../db/settings.ts";
import { getSetting } from "../../db/settings.ts";
import { addWorkout, testContext } from "../../db/test/helpers.ts";
import en from "../../i18n/en.json";
import { initI18n } from "../../i18n/i18n.ts";
import type { Files } from "../../platform/files.ts";
import { renderApp } from "../../test/renderApp.tsx";
import { dismissReminder } from "./reminder.ts";

beforeEach(async () => {
  await initI18n("en");
});
afterEach(() => {
  vi.restoreAllMocks();
});

const files = (): Files => ({
  keepsIn: "documents",
  share: vi.fn(() => Promise.resolve("shared" as const)),
  keep: vi.fn(() => Promise.resolve("documents" as const)),
});

/** The test clock is at 1 Jan 2026: a workout from November makes a backup due. */
async function dueCtx() {
  const ctx = await testContext();
  await addWorkout(ctx, {
    started_at: "2025-11-01T10:00:00.000Z",
    ended_at: "2025-11-01T11:00:00.000Z",
    local_date: "2025-11-01",
  });
  return ctx;
}

const reminder = () =>
  screen.findByRole("region", { name: en.data.reminder.label });

describe("Backup reminder", () => {
  it("shows on the Workout start screen when due; Not now hides it", async () => {
    const ctx = await dueCtx();
    await renderApp("/workout", { ctx, files: files() });
    const note = await reminder();
    expect(within(note).getByText(en.data.reminder.text)).toBeTruthy();
    await userEvent.click(
      within(note).getByRole("button", { name: en.data.reminder.later }),
    );
    await waitFor(() => {
      expect(
        screen.queryByRole("region", { name: en.data.reminder.label }),
      ).toBe(null);
    });
    expect(await getSetting(ctx, "backup_reminder_dismissed_at")).not.toBe(
      null,
    );
  });

  it("Back up now shares the backup and hides it", async () => {
    const ctx = await dueCtx();
    const share = vi.fn(() => Promise.resolve("shared" as const));
    await renderApp("/workout", { ctx, files: { ...files(), share } });
    const note = await reminder();
    await userEvent.click(
      within(note).getByRole("button", { name: en.data.backup }),
    );
    await waitFor(() => {
      expect(
        screen.queryByRole("region", { name: en.data.reminder.label }),
      ).toBe(null);
    });
    expect(share).toHaveBeenCalledTimes(1);
    expect(await getSetting(ctx, "last_backup_at")).not.toBe(null);
  });

  it.each(["/workout", "/settings"])(
    "requires a confirmed web download on %s",
    async (route) => {
      const ctx = await dueCtx();
      await renderApp(route, {
        ctx,
        files: { ...files(), keepsIn: "downloads" },
      });
      const start = async () => {
        await userEvent.click(
          await screen.findByRole("button", { name: en.data.backup }),
        );
        return screen.findByRole("dialog", { name: en.data.checkBackup.title });
      };
      const dialog = await start();
      await userEvent.click(
        within(dialog).getByRole("button", { name: en.data.cancel }),
      );
      expect(await getSetting(ctx, "last_backup_at")).toBeNull();
      const retry = await start();
      await userEvent.click(
        within(retry).getByRole("button", { name: en.data.checkBackup.saved }),
      );
      await waitFor(async () => {
        expect(await getSetting(ctx, "last_backup_at")).not.toBeNull();
      });
    },
  );

  it.each(["/settings", "/workout"])(
    "blocks a second backup while recording confirmation on %s",
    async (route) => {
      const ctx = await dueCtx();
      const original = settings.setSetting;
      let release!: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      vi.spyOn(settings, "setSetting").mockImplementation(
        async (c, key, value) => {
          if (key === "last_backup_at") await gate;
          await original(c, key, value);
        },
      );
      await renderApp(route, {
        ctx,
        files: { ...files(), keepsIn: "downloads" },
      });
      const button = await screen.findByRole("button", {
        name: en.data.backup,
      });
      await userEvent.click(button);
      await userEvent.click(
        await screen.findByRole("button", { name: en.data.checkBackup.saved }),
      );
      try {
        expect(button).toBeDisabled();
      } finally {
        release();
      }
      await waitFor(async () => {
        expect(await getSetting(ctx, "last_backup_at")).not.toBeNull();
      });
    },
  );

  it("not shown when no backup is due", async () => {
    const ctx = await testContext();
    await addWorkout(ctx);
    await renderApp("/workout", { ctx, files: files() });
    await screen.findByRole("button", { name: en.workout.start });
    expect(screen.queryByRole("region", { name: en.data.reminder.label })).toBe(
      null,
    );
  });

  it("Settings shows the note when due, even after Not now", async () => {
    const ctx = await dueCtx();
    await dismissReminder(ctx);
    await renderApp("/settings", { ctx, files: files() });
    const group = await screen.findByRole("group", { name: en.data.title });
    expect(
      await within(group).findByText(en.data.reminder.settings),
    ).toBeTruthy();
  });
});
