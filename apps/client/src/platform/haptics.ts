import {
  ImpactStyle,
  NotificationType,
  type HapticsPlugin,
} from "@capacitor/haptics";
import { warnOnce } from "./warn.ts";

export type Haptics = {
  /** A light tick (set done). */
  tap(): Promise<void>;
  /** A noticeable buzz (rest over). */
  alert(): Promise<void>;
};

type Deps = {
  native: boolean;
  plugin?: HapticsPlugin;
  vibrate?: (pattern: number | number[]) => boolean;
};

export function createHaptics({ native, plugin, vibrate }: Deps): Haptics {
  if (native && plugin !== undefined) {
    const run = async (kind: string, fn: () => Promise<void>) => {
      try {
        await fn();
      } catch (e) {
        warnOnce(`haptics.${kind}`, e);
      }
    };
    return {
      tap: () => run("tap", () => plugin.impact({ style: ImpactStyle.Light })),
      alert: () =>
        run("alert", () =>
          plugin.notification({ type: NotificationType.Success }),
        ),
    };
  }
  const buzz = (pattern: number | number[]) => {
    vibrate?.(pattern);
    return Promise.resolve();
  };
  return { tap: () => buzz(15), alert: () => buzz([200, 100, 200]) };
}
