import {
  exerciseKindOf,
  type Exercise,
  type PrRecord,
  type WeightUnit,
} from "@reptile/shared";
import { useTranslation } from "react-i18next";
import { isLanguage } from "../../i18n/language.ts";
import { exerciseDisplayName } from "../exercises/names.ts";
import { setLabels } from "../workout/setLabels.ts";
import { formatWeight } from "../workout/weight.ts";
import {
  formatDuration,
  formatRecordValue,
  formatVolume,
  historyDateLabel,
} from "./format.ts";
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

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">
          {historyDateLabel(
            workout.started_at,
            workout.timezone,
            new Date(),
            locale,
            t,
          )}
        </h1>
        <p className="text-muted">
          {summary.setsDone === 0
            ? formatDuration(summary.durationMs, t)
            : t("history.summary.stats", {
                duration: formatDuration(summary.durationMs, t),
                count: summary.setsDone,
                volume: formatVolume(summary.volumeKg, unit, locale),
              })}
        </p>
      </div>

      {summary.setsDone === 0 ? (
        <p>{t("history.noSets")}</p>
      ) : (
        <>
          {summary.records.length > 0 && (
            <section aria-labelledby="summary-records">
              <h2 id="summary-records" className="font-semibold">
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
            <p className="flex flex-wrap gap-x-1">
              {summary.muscles.primary.map((m, i) => (
                <span key={m}>
                  {i > 0 && <span aria-hidden>· </span>}
                  {muscle(m)}
                </span>
              ))}
              {summary.muscles.secondary.map((m) => (
                <span key={m} className="text-muted">
                  <span aria-hidden>· </span>
                  {muscle(m)}
                </span>
              ))}
            </p>
          </section>

          {exercises.map(({ exercise, sets }, i) => {
            const done = sets.filter((s) => s.completed_at !== null);
            if (done.length === 0) return null;
            const kind = exerciseKindOf(exercise.equipment);
            const labels = setLabels(done);
            const name = exerciseDisplayName(exercise, lang);
            return (
              <section
                key={`${exercise.id}-${String(i)}`}
                aria-label={name}
                className="rounded-2xl bg-surface p-3"
              >
                <h3 className="font-semibold">{name}</h3>
                <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                  {done.map((s, j) => {
                    const weight = weightText(
                      s.weight_value,
                      s.weight_unit,
                      kind,
                      unit,
                      locale,
                    );
                    const text = `${labels[j] ?? ""} ${weight}×${String(s.reps ?? 0)}`;
                    const pr = summary.prSetIds.has(s.id);
                    return (
                      <li
                        key={s.id}
                        aria-label={pr ? `${text}, ${t("history.pr")}` : text}
                        className="tabular-nums"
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
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}

function weightText(
  value: number | null,
  setUnit: WeightUnit,
  kind: ReturnType<typeof exerciseKindOf>,
  unit: WeightUnit,
  locale: string,
): string {
  const w = formatWeight(value, kind, locale) || "–";
  return kind === "weighted" && setUnit !== unit ? `${w} ${setUnit}` : w;
}
