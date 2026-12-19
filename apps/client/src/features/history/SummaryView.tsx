import { timedText } from "../workout/setLabels.ts";
import { exerciseKindOf, type Exercise, type PrRecord } from "@reptile/shared";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { MuscleMap } from "../../components/MuscleMap.tsx";
import { isLanguage } from "../../i18n/language.ts";
import { exerciseDisplayName } from "../exercises/names.ts";
import { setLabels, setWeightText } from "../workout/setLabels.ts";
import {
  formatDuration,
  formatRecordValue,
  formatVolume,
  historyDateLabel,
} from "./format.ts";
import { RoutineComparison } from "./RoutineComparison.tsx";
import type { WorkoutSummaryData } from "./useWorkoutSummary.ts";

function Star() {
  return (
    <span aria-hidden className="text-accent">
      ★
    </span>
  );
}

/** The read-only summary of a finished workout. */
export function SummaryView({ data }: { data: WorkoutSummaryData }) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const lang = isLanguage(locale) ? locale : "en";
  const { workout, exercises, summary, unit } = data;
  const exerciseOfSet = new Map<string, Exercise>();
  for (const { exercise, sets } of exercises)
    for (const s of sets) exerciseOfSet.set(s.id, exercise);
  const muscle = (m: string) => t(`muscles.${m}`);

  const recordLine = (record: PrRecord) => {
    const exercise = exerciseOfSet.get(record.setId);
    const first = record.events[0];
    if (exercise === undefined || first === undefined) return "";
    const kind = exerciseKindOf(exercise.equipment);
    const value = (v: number) =>
      formatRecordValue({ type: first.type, value: v }, unit, kind, locale);
    return t("history.recordLine", {
      exercise: exerciseDisplayName(exercise, lang),
      types: new Intl.ListFormat(locale, { type: "conjunction" }).format(
        record.types.map((type) => t(`history.prType.${type}`)),
      ),
      value: value(first.value),
      previous: value(first.previous),
    });
  };

  const date = historyDateLabel(
    workout.started_at,
    workout.timezone,
    new Date(),
    locale,
    t,
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="card">
        <h1 className="page-title">{workout.title ?? date}</h1>
        {workout.title !== null && <p className="text-muted">{date}</p>}
        <p className="mt-2 font-semibold text-accent tabular-nums">
          {summary.setsDone === 0
            ? formatDuration(summary.durationMs, t)
            : t("history.summary.stats", {
                duration: formatDuration(summary.durationMs, t),
                count: summary.setsDone,
                volume: formatVolume(summary.volumeKg, unit, locale),
              })}
        </p>
        {workout.notes !== null && (
          <p className="mt-2 break-words whitespace-pre-line">
            <span className="sr-only">{t("history.note")}: </span>
            {workout.notes}
          </p>
        )}
      </div>

      {summary.setsDone === 0 ? (
        <p>{t("history.noSets")}</p>
      ) : (
        <>
          <RoutineComparison data={data} />
          {summary.records.length > 0 && (
            <section
              aria-labelledby="summary-records"
              className="card bg-tonal text-on-tonal"
            >
              <h2 id="summary-records" className="record-title section-title">
                <Star />{" "}
                {t("history.records", { count: summary.records.length })}
              </h2>
              <ul className="mt-1 flex flex-col gap-1">
                {summary.records.map((r) => (
                  <li key={r.setId} className="flex gap-2">
                    <Star />
                    <span>{recordLine(r)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="summary-muscles">
            <h2 id="summary-muscles" className="sr-only">
              {t("history.summary.muscles")}
            </h2>
            <MuscleMap
              primary={summary.muscles.primary}
              secondary={summary.muscles.secondary}
              on="bg"
              className="mx-auto mb-2 w-[235px] max-w-full"
            />
            <p className="flex flex-wrap gap-x-1">
              {summary.muscles.primary.map((m, i) => (
                <span key={m}>
                  {i > 0 && <span aria-hidden>· </span>}
                  {muscle(m)}
                </span>
              ))}
              {summary.muscles.secondary.length > 0 && (
                <span className="text-muted">
                  <span>{t("history.summary.secondary")}</span>{" "}
                  {summary.muscles.secondary.map(muscle).join(" · ")}
                </span>
              )}
            </p>
          </section>

          {exercises.map(({ exercise, sets, note }, i) => {
            const done = sets.filter((s) => s.completed_at !== null);
            if (done.length === 0 && note === null) return null;
            const kind = exerciseKindOf(exercise.equipment);
            const labels = setLabels(done);
            const name = exerciseDisplayName(exercise, lang);
            return (
              <section
                key={`${exercise.id}-${String(i)}`}
                aria-label={name}
                className="card"
              >
                <h3 className="font-semibold">
                  <Link
                    to="/exercises/$exerciseId"
                    params={{ exerciseId: exercise.id }}
                    className="inline-flex min-h-11 items-center text-accent underline-offset-2 hover:underline"
                  >
                    {name}
                  </Link>
                </h3>
                <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                  {done.map((s, j) => {
                    const weight = setWeightText(s, unit, kind, locale);
                    const text = `${labels[j] ?? ""} ${s.duration_sec != null ? timedText(s) : weight + "×" + String(s.reps ?? 0)}`;
                    const pr = summary.prSetIds.has(s.id);
                    return (
                      <li
                        key={s.id}
                        className="rounded-lg bg-raised px-2 py-1 tabular-nums"
                      >
                        {text}
                        {pr && (
                          <>
                            {" "}
                            <Star />
                            <span className="sr-only">{t("history.pr")}</span>
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {note !== null && (
                  <p className="mt-1 break-words whitespace-pre-line text-sm text-muted">
                    <span className="sr-only">{t("history.note")}: </span>
                    {note}
                  </p>
                )}
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}
