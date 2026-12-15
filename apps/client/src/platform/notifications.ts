import type { LocalNotificationsPlugin } from "@capacitor/local-notifications";
import { warnOnce } from "./warn.ts";

/** "unsupported": no system notifications here (the web build). */
export type NotificationPermission =
  "granted" | "denied" | "prompt" | "unsupported";

/** The one "rest over" system notification (native only). */
export type Notifications = {
  /** Current permission, without asking. */
  permission(): Promise<NotificationPermission>;
  /** Asks once if undecided; resolves to the outcome. */
  ensurePermission(): Promise<"granted" | "denied">;
  /** Android 12+: may alarms fire exactly? iOS and web: true. */
  exactAllowed(): Promise<boolean>;
  /** Opens Android's "Alarms & reminders" screen for the app. */
  openExactSettings(): Promise<void>;
  /** Schedules it for `at`, replacing any earlier one. */
  schedule(at: Date, title: string, body: string): Promise<void>;
  /** Cancels a pending one and clears a shown one. */
  cancel(): Promise<void>;
};

export const REST_NOTIFICATION_ID = 1001;
const ref = { notifications: [{ id: REST_NOTIFICATION_ID }] };

type Deps = {
  native: boolean;
  android: boolean;
  plugin?: LocalNotificationsPlugin;
};

const asPermission = (s: string): NotificationPermission =>
  s === "granted" ? "granted" : s === "denied" ? "denied" : "prompt";

export function createNotifications({
  native,
  android,
  plugin,
}: Deps): Notifications {
  if (!native || plugin === undefined) {
    return {
      permission: () => Promise.resolve("unsupported"),
      ensurePermission: () => Promise.resolve("denied"),
      exactAllowed: () => Promise.resolve(true),
      openExactSettings: () => Promise.resolve(),
      schedule: () => Promise.resolve(),
      cancel: () => Promise.resolve(),
    };
  }

  const permission = async (): Promise<NotificationPermission> => {
    try {
      return asPermission((await plugin.checkPermissions()).display);
    } catch (e) {
      warnOnce("notifications.permission", e);
      return "denied";
    }
  };

  const cancel = async (): Promise<void> => {
    try {
      await plugin.cancel(ref);
      await plugin.removeDeliveredNotifications({
        notifications: [{ id: REST_NOTIFICATION_ID, title: "", body: "" }],
      });
    } catch (e) {
      warnOnce("notifications.cancel", e);
    }
  };

  return {
    permission,
    async ensurePermission() {
      const now = await permission();
      if (now === "granted") return "granted";
      if (now !== "prompt") return "denied";
      try {
        const asked = (await plugin.requestPermissions()).display;
        return asked === "granted" ? "granted" : "denied";
      } catch (e) {
        warnOnce("notifications.request", e);
        return "denied";
      }
    },
    async exactAllowed() {
      if (!android) return true;
      try {
        return (
          (await plugin.checkExactNotificationSetting()).exact_alarm ===
          "granted"
        );
      } catch (e) {
        warnOnce("notifications.exact", e);
        return false;
      }
    },
    async openExactSettings() {
      if (!android) return;
      try {
        await plugin.changeExactNotificationSetting();
      } catch (e) {
        warnOnce("notifications.exactSettings", e);
      }
    },
    async schedule(at, title, body) {
      try {
        await plugin.cancel(ref);
        await plugin.schedule({
          notifications: [
            {
              id: REST_NOTIFICATION_ID,
              title,
              body,
              schedule: { at, allowWhileIdle: true },
            },
          ],
        });
      } catch (e) {
        warnOnce("notifications.schedule", e);
      }
    },
    cancel,
  };
}
