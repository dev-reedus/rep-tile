import type { WeightUnit } from "@reptile/shared";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { AreaDot } from "../../components/AreaDot.tsx";
import { isLanguage } from "../../i18n/language.ts";
import { exerciseDisplayName } from "../exercises/names.ts";
import { historyDateLabel, workoutStats } from "./format.ts";
import type { HistoryRowData } from "./useHistoryMonth.ts";

const SHOWN = 3;

export function HistoryRow({
  row,
  records,
  unit,
  now,
}: {
  row: HistoryRowData;
  records: number;
  unit: WeightUnit;
  now: Date;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const lang = isLanguage(locale) ? locale : "en";
  const { workout, exercises, totals, areas } = row;
  const names = exercises.map((e) => exerciseDisplayName(e, lang));
  const exerciseLine =
    names.length === 0
      ? t("history.emptyWorkout")
      : names.slice(0, SHOWN).join(", ") +
        (names.length > SHOWN
          ? ` ${t("history.more", { count: names.length - SHOWN })}`
          : "");
  const stats = workoutStats(totals, unit, locale, t);

  return (
    <Link
      to="/history/$workoutId"
      params={{ workoutId: workout.id }}
      state={{ fromHistory: true }}
      className="flex min-h-11 flex-col gap-0.5 rounded-2xl bg-surface px-4 py-3 hover:bg-raised"
    >
      <span className="flex items-baseline gap-2">
        <span className="min-w-0 flex-1 text-sm text-muted">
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
      <span className="leading-snug font-bold wrap-anywhere">
        {workout.title ?? exerciseLine}
      </span>
      {workout.title !== null && (
        <span className="text-sm text-muted">{exerciseLine}</span>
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
    </Link>
  );
}
