import { createLiveRest, type LiveRest } from "./liveRest.ts";
import { createContext, useContext, type ReactNode } from "react";
import type { Files } from "./files.ts";
import { createHaptics, type Haptics } from "./haptics.ts";
import type { KeepAwake } from "./keepAwake.ts";
import { createNotifications, type Notifications } from "./notifications.ts";
import { createSound, type Sound } from "./sound.ts";

export type Platform = {
  keepAwake: KeepAwake;
  liveRest: LiveRest;
  notifications: Notifications;
  haptics: Haptics;
  sound: Sound;
  files: Files;
};

const noop = () => Promise.resolve();
/** Silent defaults: nothing native, no vibration, no sound. */
export const silentPlatform: Platform = {
  keepAwake: { keepAwake: noop, allowSleep: noop },
  liveRest: createLiveRest(false),
  notifications: createNotifications({ native: false, android: false }),
  haptics: createHaptics({ native: false }),
  sound: createSound(undefined),
  // Nothing is saved: a share counts as cancelled, keeping a copy fails.
  files: {
    keepsIn: "downloads",
    share: () => Promise.resolve("cancelled"),
    keep: () => Promise.reject(new Error("no file storage")),
  },
};
const PlatformContext = createContext<Platform>(silentPlatform);

export function PlatformProvider({
  value,
  children,
}: {
  value: Platform;
  children: ReactNode;
}) {
  return (
    <PlatformContext.Provider value={value}>
      {children}
    </PlatformContext.Provider>
  );
}

export function usePlatform(): Platform {
  return useContext(PlatformContext);
}
