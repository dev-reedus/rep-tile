import type { DbContext } from "../../db/context.ts";
import { getSetting, setSetting } from "../../db/settings.ts";
import { hasUserData } from "./importJson.ts";

const THIRTY_DAYS = 30 * 86_400_000;

const olderThan30Days = (iso: unknown, now: Date) =>
  typeof iso === "string" && now.getTime() - Date.parse(iso) >= THIRTY_DAYS;

/**
 * True when the user has data and no backup for 30 days: since the last
 * backup, or, if there's never been one, since the first workout. A
 * dismissal hides it for 30 days (Settings passes ignoreDismissed).
 */
export async function backupDue(
  ctx: DbContext,
  now: Date,
  opts: { ignoreDismissed?: boolean } = {},
): Promise<boolean> {
  if (!(await hasUserData(ctx))) return false;
  if (opts.ignoreDismissed !== true) {
    const dismissed = await getSetting(ctx, "backup_reminder_dismissed_at");
    if (typeof dismissed === "string" && !olderThan30Days(dismissed, now))
      return false;
  }
  const last = await getSetting(ctx, "last_backup_at");
  if (typeof last === "string") return olderThan30Days(last, now);
  const rows = await ctx.db.all<{ first: string | null }>(
    "SELECT MIN(started_at) AS first FROM workouts WHERE deleted_at IS NULL",
  );
  return olderThan30Days(rows[0]?.first ?? null, now);
}

/** "Not now": hides the Workout tab's reminder for 30 days. */
export function dismissReminder(ctx: DbContext): Promise<void> {
  return setSetting(ctx, "backup_reminder_dismissed_at", ctx.now());
}
