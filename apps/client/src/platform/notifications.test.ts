import type { LocalNotificationsPlugin } from "@capacitor/local-notifications";
import { describe, expect, it, vi } from "vitest";
import { createNotifications, REST_NOTIFICATION_ID } from "./notifications.ts";

function fakePlugin(over: Partial<Record<string, unknown>> = {}) {
  const p = {
    schedule: vi.fn(() => Promise.resolve({ notifications: [] })),
    cancel: vi.fn(() => Promise.resolve()),
    removeDeliveredNotifications: vi.fn(() => Promise.resolve()),
    checkPermissions: vi.fn(() => Promise.resolve({ display: "prompt" })),
    requestPermissions: vi.fn(() => Promise.resolve({ display: "granted" })),
    checkExactNotificationSetting: vi.fn(() =>
      Promise.resolve({ exact_alarm: "denied" }),
    ),
    changeExactNotificationSetting: vi.fn(() =>
      Promise.resolve({ exact_alarm: "granted" }),
    ),
    ...over,
  };
  return { p, plugin: p as unknown as LocalNotificationsPlugin };
}

const at = new Date("2026-01-01T10:02:00.000Z");

describe("createNotifications", () => {
  it("schedule replaces the one rest notification", async () => {
    const { p, plugin } = fakePlugin();
    const n = createNotifications({ native: true, android: true, plugin });
    await n.schedule(at, "Rest over", "Bench: next set");
    expect(p.cancel).toHaveBeenCalledWith({
      notifications: [{ id: REST_NOTIFICATION_ID }],
    });
    expect(p.schedule).toHaveBeenCalledWith({
      notifications: [
        {
          id: REST_NOTIFICATION_ID,
          title: "Rest over",
          body: "Bench: next set",
          schedule: { at, allowWhileIdle: true },
        },
      ],
    });
    expect(p.cancel.mock.invocationCallOrder[0]).toBeLessThan(
      p.schedule.mock.invocationCallOrder[0] ?? 0,
    );
  });

  it("cancel drops the pending one and clears a shown one", async () => {
    const { p, plugin } = fakePlugin();
    const n = createNotifications({ native: true, android: true, plugin });
    await n.cancel();
    expect(p.cancel).toHaveBeenCalledWith({
      notifications: [{ id: REST_NOTIFICATION_ID }],
    });
    expect(p.removeDeliveredNotifications).toHaveBeenCalledWith({
      notifications: [
        expect.objectContaining({ id: REST_NOTIFICATION_ID }) as unknown,
      ],
    });
  });

  it("permission: asks only when not yet decided", async () => {
    const { p, plugin } = fakePlugin();
    const n = createNotifications({ native: true, android: true, plugin });
    expect(await n.permission()).toBe("prompt");
    expect(await n.ensurePermission()).toBe("granted");
    expect(p.requestPermissions).toHaveBeenCalledTimes(1);

    const denied = fakePlugin({
      checkPermissions: vi.fn(() => Promise.resolve({ display: "denied" })),
    });
    const m = createNotifications({
      native: true,
      android: true,
      plugin: denied.plugin,
    });
    expect(await m.ensurePermission()).toBe("denied");
    expect(denied.p.requestPermissions).not.toHaveBeenCalled();
  });

  it("exact alarms: Android asks the plugin; iOS is always exact", async () => {
    const { p, plugin } = fakePlugin();
    const android = createNotifications({
      native: true,
      android: true,
      plugin,
    });
    expect(await android.exactAllowed()).toBe(false);
    await android.openExactSettings();
    expect(p.changeExactNotificationSetting).toHaveBeenCalledTimes(1);

    const ios = fakePlugin();
    const n = createNotifications({
      native: true,
      android: false,
      plugin: ios.plugin,
    });
    expect(await n.exactAllowed()).toBe(true);
    expect(ios.p.checkExactNotificationSetting).not.toHaveBeenCalled();
  });

  it("web: no system notifications, and no plugin calls", async () => {
    const { p, plugin } = fakePlugin();
    const n = createNotifications({ native: false, android: false, plugin });
    expect(await n.permission()).toBe("unsupported");
    expect(await n.ensurePermission()).toBe("denied");
    expect(await n.exactAllowed()).toBe(true);
    await n.schedule(at, "t", "b");
    await n.cancel();
    await n.openExactSettings();
    for (const fn of Object.values(p)) expect(fn).not.toHaveBeenCalled();
  });

  it("a failing plugin never throws", async () => {
    const boom = vi.fn(() => Promise.reject(new Error("boom")));
    const { plugin } = fakePlugin({
      schedule: boom,
      cancel: boom,
      removeDeliveredNotifications: boom,
      checkPermissions: boom,
      requestPermissions: boom,
      checkExactNotificationSetting: boom,
      changeExactNotificationSetting: boom,
    });
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const n = createNotifications({ native: true, android: true, plugin });
    await expect(n.schedule(at, "t", "b")).resolves.toBeUndefined();
    await expect(n.cancel()).resolves.toBeUndefined();
    expect(await n.permission()).toBe("denied");
    expect(await n.ensurePermission()).toBe("denied");
    expect(await n.exactAllowed()).toBe(false);
    await expect(n.openExactSettings()).resolves.toBeUndefined();
  });
});
