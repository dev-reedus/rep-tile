import { useId } from "react";
import { fromKg, type WeightUnit } from "@reptile/shared";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "recharts";
import type { Metric, Point } from "./progressData.ts";

const HEIGHT = 220;

type Props = {
  points: readonly Point[];
  metric: Metric;
  unit: WeightUnit;
  locale: string;
  selected: string | null;
  onSelect: (workoutId: string | null) => void;
  /** The figure's accessible summary. */
  label: string;
  /** Read after the summary: how to step through points by keyboard. */
  keysHint: string;
};

type Datum = { time: number; value: number; workoutId: string };

type DotProps = {
  cx?: number;
  cy?: number;
  payload?: Datum;
  selected: string | null;
  onSelect: (workoutId: string | null) => void;
};

/** A small dot inside a 44 px tap target; bigger and filled when selected. */
function timeOfDayMs(iso: string): number {
  const d = new Date(iso);
  return ((d.getHours() * 60 + d.getMinutes()) * 60 + d.getSeconds()) * 1000;
}

function Dot({ cx, cy, payload, selected, onSelect }: DotProps) {
  if (cx === undefined || cy === undefined || payload === undefined)
    return null;
  const on = payload.workoutId === selected;
  return (
    <g
      className="cursor-pointer"
      data-testid="progress-dot"
      onClick={() => {
        onSelect(on ? null : payload.workoutId);
      }}
    >
      <circle cx={cx} cy={cy} r={22} fill="transparent" />
      <circle
        cx={cx}
        cy={cy}
        r={on ? 7 : 4.5}
        fill={on ? "var(--color-accent)" : "var(--color-bg)"}
        stroke="var(--color-accent)"
        strokeWidth={2}
      />
    </g>
  );
}

/**
 * One line, a dot per session. Tapping a dot selects that session (again to
 * clear); with the figure focused, arrow keys, Home and End step through
 * sessions and Escape clears. Lazy-loaded: Recharts stays out of the main bundle.
 */
export default function ProgressChart({
  points,
  metric,
  unit,
  locale,
  selected,
  onSelect,
  label,
  keysHint,
}: Props) {
  const hintId = useId();
  const ids = points.map((p) => p.workoutId);
  const step = (key: string): string | null | undefined => {
    const at = selected === null ? -1 : ids.indexOf(selected);
    const last = ids.length - 1;
    switch (key) {
      case "ArrowRight":
      case "ArrowUp":
        return ids[at < 0 ? 0 : Math.min(at + 1, last)];
      case "ArrowLeft":
      case "ArrowDown":
        return ids[at < 0 ? last : Math.max(at - 1, 0)];
      case "Home":
        return ids[0];
      case "End":
        return ids[last];
      case "Escape":
        return null;
      default:
        return undefined;
    }
  };
  const weight = metric !== "reps";
  const data: Datum[] = points.map((p) => ({
    // The training day, plus the local time of day so that two workouts
    // on one day sit side by side.
    time: Date.parse(`${p.localDate}T00:00:00Z`) + timeOfDayMs(p.startedAt),
    value: weight ? fromKg(p.value, unit) : p.value,
    workoutId: p.workoutId,
  }));
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const date = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

  return (
    <figure
      aria-label={label}
      aria-describedby={hintId}
      tabIndex={0}
      className="m-0 rounded-xl focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
      style={{ height: HEIGHT }}
      onKeyDown={(e) => {
        const next = step(e.key);
        if (next === undefined) return;
        e.preventDefault();
        onSelect(next);
      }}
    >
      <span id={hintId} className="sr-only">
        {keysHint}
      </span>
      <div aria-hidden="true" className="h-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={data}
            margin={{ top: 12, right: 16, bottom: 4, left: 0 }}
          >
            <CartesianGrid stroke="var(--color-border)" vertical={false} />
            <XAxis
              dataKey="time"
              type="number"
              scale="time"
              domain={["dataMin", "dataMax"]}
              padding={{ left: 16, right: 16 }}
              tickFormatter={(t: number) => date.format(new Date(t))}
              tick={{ fill: "var(--color-muted)", fontSize: 12 }}
              stroke="var(--color-border)"
              minTickGap={24}
            />
            <YAxis
              domain={["auto", "auto"]}
              width={44}
              tickFormatter={(v: number) => number.format(v)}
              tick={{ fill: "var(--color-muted)", fontSize: 12 }}
              stroke="var(--color-border)"
              allowDecimals={weight}
            />
            <Line
              dataKey="value"
              type="monotone"
              stroke="var(--color-accent)"
              strokeWidth={2}
              isAnimationActive={false}
              dot={(props: Omit<DotProps, "selected" | "onSelect">) => (
                <Dot
                  key={props.payload?.workoutId}
                  cx={props.cx}
                  cy={props.cy}
                  payload={props.payload}
                  selected={selected}
                  onSelect={onSelect}
                />
              )}
              activeDot={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
