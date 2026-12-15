import type { SetType } from "@reptile/shared";

/** A running rest. Device-local; time left is always `endsAt − now`. */
export type RestState = {
  workoutId: string;
  setId: string;
  exerciseName: string;
  startedAt: string;
  durationSec: number;
  endsAt: string;
  /** A system notification was scheduled for the end. */
  notified: boolean;
};

export const MAX_REST_SEC = 3600;
export const WARMUP_REST_SEC = 60;

const clampSec = (sec: number) => Math.min(MAX_REST_SEC, Math.max(0, sec));
const plusSec = (d: Date, sec: number) =>
  new Date(d.getTime() + sec * 1000).toISOString();

export function startRest(
  input: {
    workoutId: string;
    setId: string;
    exerciseName: string;
    durationSec: number;
  },
  now: Date,
): RestState {
  const durationSec = clampSec(input.durationSec);
  return {
    ...input,
    durationSec,
    startedAt: now.toISOString(),
    endsAt: plusSec(now, durationSec),
    notified: false,
  };
}

/** ±seconds on this rest only; never ends before `now`. */
export function adjustRest(
  state: RestState,
  deltaSec: number,
  now: Date,
): RestState {
  const durationSec = clampSec(state.durationSec + deltaSec);
  const start = new Date(state.startedAt);
  const endsMs = Math.max(now.getTime(), start.getTime() + durationSec * 1000);
  return { ...state, durationSec, endsAt: new Date(endsMs).toISOString() };
}

/** Starts the same rest again from `now` with a new length (chips). */
export function restartRest(
  state: RestState,
  durationSec: number,
  now: Date,
): RestState {
  const sec = clampSec(durationSec);
  return {
    ...state,
    durationSec: sec,
    startedAt: now.toISOString(),
    endsAt: plusSec(now, sec),
  };
}

export function remainingMs(state: RestState, now: Date): number {
  return Math.max(0, new Date(state.endsAt).getTime() - now.getTime());
}

export function isOver(state: RestState, now: Date): boolean {
  return remainingMs(state, now) === 0;
}

/**
 * How long a tick of this set type rests, or null for none: working and
 * failure sets use the exercise default (0 = Off), warm-ups a fixed minute,
 * drop sets none.
 */
export function restDurationFor(
  setType: SetType,
  defaultRestSec: number,
): number | null {
  switch (setType) {
    case "warmup":
      return WARMUP_REST_SEC;
    case "drop":
      return null;
    case "working":
    case "failure":
      return defaultRestSec > 0 ? clampSec(defaultRestSec) : null;
  }
}

/** Recent rest lengths: most recent first, distinct, at most 4. */
export function pushRecent(recent: readonly number[], sec: number): number[] {
  if (sec <= 0) return [...recent];
  return [sec, ...recent.filter((s) => s !== sec)].slice(0, 4);
}

/** `m:ss`. */
export function formatRest(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${String(Math.floor(s / 60))}:${String(s % 60).padStart(2, "0")}`;
}
