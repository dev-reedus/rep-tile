import { Capacitor } from "@capacitor/core";
import { KeepAwake as KeepAwakePlugin } from "@capacitor-community/keep-awake";
import { createKeepAwake } from "./keepAwake.ts";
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
  };
}
