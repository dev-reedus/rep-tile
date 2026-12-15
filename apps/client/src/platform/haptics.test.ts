import type { HapticsPlugin } from "@capacitor/haptics";
import { ImpactStyle, NotificationType } from "@capacitor/haptics";
import { describe, expect, it, vi } from "vitest";
import { createHaptics } from "./haptics.ts";

describe("createHaptics", () => {
  it("native: a light tap and a success alert", async () => {
    const p = {
      impact: vi.fn(() => Promise.resolve()),
      notification: vi.fn(() => Promise.resolve()),
    };
    const h = createHaptics({
      native: true,
      plugin: p as unknown as HapticsPlugin,
    });
    await h.tap();
    await h.alert();
    expect(p.impact).toHaveBeenCalledWith({ style: ImpactStyle.Light });
    expect(p.notification).toHaveBeenCalledWith({
      type: NotificationType.Success,
    });
  });

  it("web: navigator.vibrate patterns where it exists", async () => {
    const vibrate = vi.fn(() => true);
    const h = createHaptics({ native: false, vibrate });
    await h.tap();
    await h.alert();
    expect(vibrate).toHaveBeenNthCalledWith(1, 15);
    expect(vibrate).toHaveBeenNthCalledWith(2, [200, 100, 200]);
  });

  it("web without vibration, or a failing plugin: silent", async () => {
    await expect(createHaptics({ native: false }).alert()).resolves.toBe(
      undefined,
    );
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const boom = vi.fn(() => Promise.reject(new Error("boom")));
    const h = createHaptics({
      native: true,
      plugin: { impact: boom, notification: boom } as unknown as HapticsPlugin,
    });
    await expect(h.tap()).resolves.toBeUndefined();
    await expect(h.alert()).resolves.toBeUndefined();
  });
});
