import { describe, expect, it } from "vitest";
import { softDeleteRow } from "../../db/repository.ts";
import { setSetting } from "../../db/settings.ts";
import { addWorkout, testContext } from "../../db/test/helpers.ts";
import { backupDue, dismissReminder } from "./reminder.ts";

const DAY = 86_400_000;
const NOW = new Date("2026-06-01T12:00:00.000Z");
const ago = (days: number) =>
  new Date(NOW.getTime() - days * DAY).toISOString();

async function withWorkout(daysAgo: number) {
  const ctx = await testContext();
  await addWorkout(ctx, { started_at: ago(daysAgo), ended_at: ago(daysAgo) });
  return ctx;
}

describe("backupDue", () => {
  it("never without data", async () => {
    expect(await backupDue(await testContext(), NOW)).toBe(false);
    const ctx = await testContext();
    const w = await addWorkout(ctx, { started_at: ago(90), ended_at: ago(90) });
    await softDeleteRow(ctx, "workouts", w.id);
    expect(await backupDue(ctx, NOW)).toBe(false);
  });

  it("never backed up: due once the first workout is 30 days old", async () => {
    expect(await backupDue(await withWorkout(29), NOW)).toBe(false);
    expect(await backupDue(await withWorkout(30), NOW)).toBe(true);
  });

  it("due 30 days after the last backup", async () => {
    const ctx = await withWorkout(400);
    await setSetting(ctx, "last_backup_at", ago(10));
    expect(await backupDue(ctx, NOW)).toBe(false);
    await setSetting(ctx, "last_backup_at", ago(31));
    expect(await backupDue(ctx, NOW)).toBe(true);
  });

  it("dismissing hides it for 30 days", async () => {
    const ctx = await withWorkout(400);
    await setSetting(ctx, "backup_reminder_dismissed_at", ago(5));
    expect(await backupDue(ctx, NOW)).toBe(false);
    expect(await backupDue(ctx, NOW, { ignoreDismissed: true })).toBe(true);
    await setSetting(ctx, "backup_reminder_dismissed_at", ago(31));
    expect(await backupDue(ctx, NOW)).toBe(true);
  });

  it("dismissReminder records the time", async () => {
    const ctx = await withWorkout(400);
    await dismissReminder(ctx);
    // testContext's clock is in January 2026; NOW is months later.
    expect(await backupDue(ctx, new Date("2026-01-05T00:00:00.000Z"))).toBe(
      false,
    );
  });
});
