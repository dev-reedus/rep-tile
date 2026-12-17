import type { WeightUnit } from "@reptile/shared";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { isLanguage } from "../../i18n/language.ts";
import { exerciseDisplayName } from "../exercises/names.ts";
import { formatDuration, formatVolume, historyDateLabel } from "./format.ts";
import type { HistoryRowData } from "./useHistoryList.ts";

const SHOWN = 3;

export function HistoryRow({
  row,
  unit,
  now,
}: {
  row: HistoryRowData;
  unit: WeightUnit;
  now: Date;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const lang = isLanguage(locale) ? locale : "en";
  const { workout, exercises, summary } = row;
  const names = exercises.map((e) => exerciseDisplayName(e, lang));
  const exerciseLine =
    names.length === 0
      ? t("history.emptyWorkout")
      : names.slice(0, SHOWN).join(", ") +
        (names.length > SHOWN
          ? ` ${t("history.more", { count: names.length - SHOWN })}`
          : "");
  const records = summary.records.length;

  return (
    <Link
      to="/history/$workoutId"
      params={{ workoutId: workout.id }}
      className="card flex min-h-11 flex-col gap-1.5 hover:bg-raised @3xl/page:h-full @3xl/page:p-5"
    >
      <span className="flex items-baseline gap-2">
        <span className="min-w-0 flex-1 text-sm font-bold text-accent">
          {historyDateLabel(
            workout.started_at,
            workout.timezone,
            now,
            locale,
            t,
          )}
        </span>
        {records > 0 && (
          <span
            role="img"
            aria-label={t("history.records", { count: records })}
            className="shrink-0 rounded-full bg-tonal px-2 py-0.5 text-sm font-bold text-on-tonal"
          >
            ★{records}
          </span>
        )}
      </span>
      {workout.title === null ? (
        <span className="text-lg leading-tight font-bold wrap-anywhere">
          {exerciseLine}
        </span>
      ) : (
        <>
          <span className="text-lg leading-tight font-bold wrap-anywhere">
            {workout.title}
          </span>
          <span className="text-sm text-muted">{exerciseLine}</span>
        </>
      )}
      <span className="mt-auto pt-1 text-sm font-medium text-muted tabular-nums">
        {summary.setsDone === 0
          ? formatDuration(summary.durationMs, t)
          : t("history.summary.stats", {
              duration: formatDuration(summary.durationMs, t),
              count: summary.setsDone,
              volume: formatVolume(summary.volumeKg, unit, locale),
            })}
      </span>
    </Link>
  );
}
