import { Capacitor } from "@capacitor/core";
import { requestPersistentStorage } from "../platform/storage.ts";
import {
  acquireTabLock,
  waitForTabLock,
  indexedDbTabLock,
} from "../platform/tabLock.ts";
import type { BootDeps } from "./boot.ts";

/** Real platform dependencies for boot(). */
export function defaultBootDeps(): BootDeps {
  const native = Capacitor.isNativePlatform();
  const locks = (navigator as Partial<Navigator>).locks;
  const tab = native
    ? { lock: () => Promise.resolve(true) }
    : locks === undefined
      ? indexedDbTabLock()
      : {
          lock: () => acquireTabLock(locks),
          waitForLock: () => waitForTabLock(locks),
        };
  return {
    ...tab,
    connect: async () => {
      const { openPlatformConnection } =
        await import("../db/connection/open-platform.ts");
      return openPlatformConnection();
    },
    persist: () => requestPersistentStorage(navigator.storage, native),
  };
}
