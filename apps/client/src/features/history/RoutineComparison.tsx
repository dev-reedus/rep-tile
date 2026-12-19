import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { formatDuration, formatVolume, historyDateLabel } from "./format.ts";
import type { WorkoutSummaryData } from "./useWorkoutSummary.ts";

export function RoutineComparison({ data }: { data: WorkoutSummaryData }) {
  const { t, i18n } = useTranslation();
  const { summary, previous, unit } = data;
  if (!previous) return null;
  const locale = i18n.language;
  const prior = previous.workout;
  const signed = new Intl.NumberFormat(locale, { signDisplay: "exceptZero" });
  const minutes = (ms: number) => Math.max(1, Math.round(ms / 60000));
  const timeChange = minutes(summary.durationMs) - minutes(previous.durationMs);
  const volume = (kg: number) => formatVolume(kg, unit, locale);
  const rows = [
    ...(previous.volumeKg > 0 || summary.volumeKg > 0
      ? [
          {
            label: t("history.compare.volume"),
            before: volume(previous.volumeKg),
            after: volume(summary.volumeKg),
            delta:
              previous.volumeKg > 0
                ? new Intl.NumberFormat(locale, {
                    style: "percent",
                    maximumFractionDigits: 1,
                    signDisplay: "exceptZero",
                  }).format(summary.volumeKg / previous.volumeKg - 1)
                : "+" + volume(summary.volumeKg),
          },
        ]
      : []),
    {
      label: t("history.compare.sets"),
      before: String(previous.setsDone),
      after: String(summary.setsDone),
      delta: signed.format(summary.setsDone - previous.setsDone),
    },
    {
      label: t("history.compare.time"),
      before: formatDuration(previous.durationMs, t),
      after: formatDuration(summary.durationMs, t),
      delta: t("history.duration.min", { m: signed.format(timeChange) }),
    },
  ];
  return (
    <section
      className="card [overflow-wrap:anywhere]"
      aria-labelledby="routine-comparison"
    >
      <h2 className="section-title" id="routine-comparison">
        {t("history.compare.title")}
      </h2>
      <Link
        to="/history/$workoutId"
        params={{ workoutId: prior.id }}
        className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-accent"
      >
        {historyDateLabel(
          prior.started_at,
          prior.timezone,
          new Date(),
          locale,
          t,
        )}{" "}
        <span aria-hidden>→</span>
      </Link>
      <dl className="grid gap-3 sm:grid-cols-3">
        {rows.map(({ label, before, after, delta }) => (
          <div key={label} className="rounded-2xl bg-bg p-3 tabular-nums">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="text-sm text-muted">
                <span className="sr-only">{t("history.compare.before")} </span>
                {before}
              </span>
              <span aria-hidden>→</span>
              <strong>
                <span className="sr-only">{t("history.compare.after")} </span>
                {after}
              </strong>
              <span className="ml-auto text-sm font-medium sm:ml-0 sm:w-full">
                {delta}
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
