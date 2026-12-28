import {
  exerciseKindOf,
  type PrRecord,
  type WeightUnit,
} from "@reptile/shared";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { AreaDot } from "../../components/AreaDot.tsx";
import { MuscleMap } from "../../components/MuscleMap.tsx";
import { isLanguage } from "../../i18n/language.ts";
import { exerciseDisplayName } from "../exercises/names.ts";
import { formatLastLine } from "../workout/setLabels.ts";
import { historyDateLabel, workoutStats } from "./format.ts";
import type { HistoryRowData } from "./useHistoryMonth.ts";

// Exercises listed on a narrow card and on a wide one.
const SHOWN = 4;
const SHOWN_WIDE = 8;

/**
 * A past workout, linking to its summary: every exercise's sets, the workout
 * note and a map of the muscles trained. Narrow cards put the map beside the
 * heading and the sets under each name; wide ones have a column for each. The
 * list item around it is the size container.
 */
export function HistoryRow({
  row,
  records,
  unit,
  now,
}: {
  row: HistoryRowData;
  records: readonly PrRecord[];
  unit: WeightUnit;
  now: Date;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const lang = isLanguage(locale) ? locale : "en";
  const { workout, exercises, totals, areas, muscles } = row;
  const stats = workoutStats(totals, unit, locale, t);
  // The exercises are listed below, so an untitled workout leads with its date.
  const heading =
    workout.title ??
    (exercises.length === 0 ? t("history.emptyWorkout") : null);
  const recordSets = new Set(records.map((r) => r.setId));
  const hasMap = muscles.primary.length > 0;
  const more = (shown: number, className: string) =>
    exercises.length > shown && (
      <span className={`text-muted ${className}`}>
        {t("history.more", { count: exercises.length - shown })}
      </span>
    );

  return (
    <Link
      to="/history/$workoutId"
      params={{ workoutId: workout.id }}
      state={{ fromHistory: true }}
      className="grid min-h-11 grid-cols-[minmax(0,1fr)_min(6.5rem,32%)] items-center gap-x-3 gap-y-2 rounded-2xl bg-surface p-4 hover:bg-raised @lg:grid-cols-[minmax(0,1fr)_10rem] @lg:gap-x-6 @lg:p-5"
    >
      <span
        className={`flex min-w-0 flex-col gap-0.5 ${hasMap ? "" : "col-span-2"}`}
      >
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span
            className={heading === null ? "font-bold" : "text-sm text-muted"}
          >
            {historyDateLabel(
              workout.started_at,
              workout.timezone,
              now,
              locale,
              t,
            )}
          </span>
          {records.length > 0 && (
            <span
              role="img"
              aria-label={t("history.records", { count: records.length })}
              className="shrink-0 rounded-full bg-tonal px-2 py-0.5 text-sm font-bold text-on-tonal"
            >
              ★{records.length}
            </span>
          )}
        </span>
        {heading !== null && (
          <span className="leading-snug font-bold wrap-anywhere">
            {heading}
          </span>
        )}
        {stats !== "" && (
          <span className="text-sm font-medium text-muted tabular-nums">
            {stats}
          </span>
        )}
        {areas.length > 0 && (
          <span className="mt-1 flex flex-wrap gap-x-3 text-sm">
            {areas.map((a) => (
              <span key={a} className="flex items-center gap-1.5">
                <AreaDot area={a} />
                {t(`areas.${a}`)}
              </span>
            ))}
          </span>
        )}
      </span>
      {hasMap && (
        <MuscleMap
          primary={muscles.primary}
          secondary={muscles.secondary}
          decorative
          unlabelled
          className="@lg:row-span-2"
        />
      )}
      {(exercises.length > 0 || workout.notes !== null) && (
        <span
          className={`col-span-2 flex min-w-0 flex-col gap-1.5 text-sm ${hasMap ? "@lg:col-span-1" : ""}`}
        >
          {exercises.slice(0, SHOWN_WIDE).map(({ exercise, sets }, i) => (
            <span
              key={i}
              className={`gap-x-4 @lg:grid-cols-2 ${i < SHOWN ? "grid" : "hidden @lg:grid"}`}
            >
              <span className="wrap-anywhere">
                {exerciseDisplayName(exercise, lang)}
                {sets.some((s) => recordSets.has(s.id)) && (
                  <span aria-hidden="true" className="text-accent">
                    {" "}
                    ★
                  </span>
                )}
              </span>{" "}
              <span className="text-muted tabular-nums">
                {formatLastLine(
                  sets,
                  unit,
                  exerciseKindOf(exercise.equipment),
                  locale,
                )}
              </span>
            </span>
          ))}
          {more(SHOWN, "@lg:hidden")}
          {more(SHOWN_WIDE, "hidden @lg:block")}
          {workout.notes !== null && (
            <span className="line-clamp-2 text-muted italic wrap-anywhere">
              <span className="sr-only">{t("history.note")}: </span>
              {workout.notes}
            </span>
          )}
        </span>
      )}
    </Link>
  );
}
