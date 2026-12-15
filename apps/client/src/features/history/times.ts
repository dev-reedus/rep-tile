import type { Workout } from "@reptile/shared";

export type TimesError =
  "endBeforeStart" | "future" | "tooLong" | "afterActive";
export type WorkoutTimes = { startedAt: string; endedAt: string };

const MAX_MS = 24 * 60 * 60 * 1000;

/** Why these times can't be saved, or null when they can. */
export function validateWorkoutTimes(
  times: WorkoutTimes,
  ctx: { now: Date; activeStartedAt: string | null },
): TimesError | null {
  const start = Date.parse(times.startedAt);
  const end = Date.parse(times.endedAt);
  if (end <= start) return "endBeforeStart";
  if (start > ctx.now.getTime() || end > ctx.now.getTime()) return "future";
  if (end - start > MAX_MS) return "tooLong";
  if (ctx.activeStartedAt !== null && start >= Date.parse(ctx.activeStartedAt))
    return "afterActive";
  return null;
}

/** A new start; the end moves by the same amount, so the duration stays. */
export function shiftStart(
  workout: Pick<Workout, "started_at" | "ended_at">,
  newStart: string,
): WorkoutTimes {
  const start = Date.parse(workout.started_at);
  const end = Date.parse(workout.ended_at ?? workout.started_at);
  const next = Date.parse(newStart);
  return {
    startedAt: new Date(next).toISOString(),
    endedAt: new Date(next + (end - start)).toISOString(),
  };
}

function parts(date: Date, timeZone: string) {
  const out: Record<string, number> = {};
  for (const p of new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date)) {
    if (p.type !== "literal") out[p.type] = Number(p.value);
  }
  return out as Record<"year" | "month" | "day" | "hour" | "minute", number>;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** ISO instant → `datetime-local` value ("2026-01-10T18:04") in `timeZone`. */
export function toLocalInput(iso: string, timeZone: string): string {
  const p = parts(new Date(iso), timeZone);
  return `${String(p.year)}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

/** `datetime-local` value in `timeZone` → ISO instant; null if malformed. */
export function fromLocalInput(value: string, timeZone: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (m === null) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number) as [
    number,
    number,
    number,
    number,
    number,
  ];
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  const wanted = Date.UTC(y, mo - 1, d, h, mi);
  // Guess with the zone's offset at that moment, then correct once (DST).
  let guess = wanted;
  for (let i = 0; i < 2; i++) {
    const p = parts(new Date(guess), timeZone);
    const shown = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
    guess += wanted - shown;
  }
  const back = parts(new Date(guess), timeZone);
  if (back.day !== d || back.month !== mo) return null;
  return new Date(guess).toISOString();
}
