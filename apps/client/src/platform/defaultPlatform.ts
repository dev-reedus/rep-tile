import { Capacitor } from "@capacitor/core";
import i18next from "i18next";
import { KeepAwake as KeepAwakePlugin } from "@capacitor-community/keep-awake";
import { Haptics as HapticsPlugin } from "@capacitor/haptics";
import { LocalNotifications } from "@capacitor/local-notifications";
import { createHaptics } from "./haptics.ts";
import { createKeepAwake } from "./keepAwake.ts";
import { createNotifications } from "./notifications.ts";
import { createSound } from "./sound.ts";
import type { Platform } from "./PlatformContext.tsx";

export function defaultPlatform(): Platform {
  const native = Capacitor.isNativePlatform();
  return {
    keepAwake: createKeepAwake({
      native,
      plugin: KeepAwakePlugin,
      ...("wakeLock" in navigator ? { wakeLock: navigator.wakeLock } : {}),
      doc: document,
    }),
    notifications: createNotifications({
      native,
      android: Capacitor.getPlatform() === "android",
      plugin: LocalNotifications,
      channelName: () => i18next.t("settings.rest.title"),
    }),
    haptics: createHaptics({
      native,
      plugin: HapticsPlugin,
      ...("vibrate" in navigator
        ? { vibrate: (p: number | number[]) => navigator.vibrate(p) }
        : {}),
    }),
    sound: createSound(
      "AudioContext" in window ? window.AudioContext : undefined,
    ),
  };
}
