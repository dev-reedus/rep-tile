import { Capacitor } from "@capacitor/core";
import { requestPersistentStorage } from "../platform/storage.ts";
import { acquireTabLock, waitForTabLock } from "../platform/tabLock.ts";
import type { BootDeps } from "./boot.ts";

/** Real platform dependencies for boot(). */
export function defaultBootDeps(): BootDeps {
  const native = Capacitor.isNativePlatform();
  return {
    // Native apps have one WebView: no lock needed.
    lock: () =>
      native ? Promise.resolve(true) : acquireTabLock(navigator.locks),
    waitForLock: () =>
      native ? Promise.resolve() : waitForTabLock(navigator.locks),
    connect: async () => {
      const { openPlatformConnection } =
        await import("../db/connection/open-platform.ts");
      return openPlatformConnection();
    },
    persist: () => requestPersistentStorage(navigator.storage, native),
  };
}
