import { z } from "zod";
import type { DbContext } from "../../db/context.ts";
import { getSetting } from "../../db/settings.ts";
import { MAX_REST_SEC, type RestState } from "./restTimer.ts";

// Device-local: a rest belongs to this phone, never synced.
const REST_KEY = "reptile.rest";
const RECENT_KEY = "reptile.restRecent";

const RestStateSchema = z.object({
  workoutId: z.string().min(1),
  setId: z.string().min(1),
  exerciseName: z.string(),
  startedAt: z.iso.datetime(),
  durationSec: z.number().int().min(0).max(MAX_REST_SEC),
  endsAt: z.iso.datetime(),
  notified: z.boolean(),
});
const RecentSchema = z.array(z.number().int().min(1).max(MAX_REST_SEC)).max(4);

function readJson(storage: Storage, key: string): unknown {
  const raw = storage.getItem(key);
  if (raw === null) return undefined;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

/** The running rest, or null. A broken stored value is dropped. */
export function loadRest(storage: Storage): RestState | null {
  const value = readJson(storage, REST_KEY);
  if (value === undefined) return null;
  const parsed = RestStateSchema.safeParse(value);
  if (parsed.success) return parsed.data;
  storage.removeItem(REST_KEY);
  return null;
}

export function saveRest(storage: Storage, state: RestState | null): void {
  if (state === null) storage.removeItem(REST_KEY);
  else storage.setItem(REST_KEY, JSON.stringify(state));
}

/** Recent rest lengths (seconds), most recent first. */
export function loadRecent(storage: Storage): number[] {
  const parsed = RecentSchema.safeParse(readJson(storage, RECENT_KEY));
  return parsed.success ? parsed.data : [];
}

export function saveRecent(storage: Storage, recent: readonly number[]): void {
  storage.setItem(RECENT_KEY, JSON.stringify(recent));
}

/** The Settings switches for rest feedback: vibration on, sound off by default. */
export async function getRestFeedback(
  ctx: DbContext,
): Promise<{ vibration: boolean; sound: boolean }> {
  const [vibration, sound] = await Promise.all([
    getSetting(ctx, "rest_vibration"),
    getSetting(ctx, "rest_sound"),
  ]);
  return { vibration: vibration !== false, sound: sound === true };
}

export function clearRestStorage(storage: Storage) {
  storage.removeItem(REST_KEY);
  storage.removeItem(RECENT_KEY);
}
