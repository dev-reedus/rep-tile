import { registerPlugin } from "@capacitor/core";
import { warnOnce } from "./warn.ts";

type Countdown = { endsAt: number; title: string; finished: string };
type Bridge = { sync(options: Countdown | { endsAt: 0 }): Promise<void> };
export type LiveRest = (timer: Countdown | null) => Promise<void>;

// Serialize native updates independently of the completion alarm. A slow
// ActivityKit request must never delay an alarm or outlive a later skip.
export function createLiveRest(native: boolean, bridge?: Bridge): LiveRest {
  if (!native) return () => Promise.resolve();
  const plugin = bridge ?? registerPlugin<Bridge>("LiveRest");
  let pending = Promise.resolve();
  return (timer) => {
    pending = pending.then(async () => {
      try {
        await plugin.sync(timer ?? { endsAt: 0 });
      } catch (error) {
        warnOnce("liveRest.sync", error);
      }
    });
    return pending;
  };
}
