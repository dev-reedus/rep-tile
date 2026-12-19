import { PR_EPSILON } from "./prs.ts";

const WINDOW = 6;
const MIN_SESSIONS = 3;
const STABLE_PERCENT = 0.5;
const PLATEAU_SESSIONS = 4;
const PLATEAU_DAYS = 21;

type Estimate = { value: number; localDate: string };
export type LiftTrend = {
  status: "progressing" | "stalling" | "declining";
  count: number;
  meanKg: number;
  slopeKg: number;
  percent: number;
  plateauDays: number | null;
};

/** One best e1RM in kg per completed workout, oldest first. Fit by session
 * index, not elapsed time. Normalize by the mean so units don't affect status. */
export function liftTrend(estimates: readonly Estimate[]): LiftTrend | null {
  const recent = estimates.slice(-WINDOW);
  const count = recent.length;
  if (count < MIN_SESSIONS) return null;
  const meanKg = recent.reduce((sum, p) => sum + p.value, 0) / count;
  let numerator = 0;
  let denominator = 0;
  for (const [i, point] of recent.entries()) {
    const x = i - (count - 1) / 2;
    numerator += x * (point.value - meanKg);
    denominator += x * x;
  }
  const slopeKg = numerator / denominator;
  const percent = (100 * slopeKg) / meanKg;
  const status =
    Math.abs(percent) <= STABLE_PERCENT + 1e-10
      ? "stalling"
      : percent > 0
        ? "progressing"
        : "declining";

  const last = recent.slice(-PLATEAU_SESSIONS);
  const first = last[0];
  const end = last.at(-1);
  let plateauDays = null;
  if (
    status === "stalling" &&
    last.length === PLATEAU_SESSIONS &&
    first &&
    end &&
    last.every((p) => p.value <= first.value + PR_EPSILON)
  ) {
    const days =
      (Date.parse(end.localDate) - Date.parse(first.localDate)) / 86400000;
    if (days >= PLATEAU_DAYS) plateauDays = days;
  }
  return { status, count, meanKg, slopeKg, percent, plateauDays };
}
