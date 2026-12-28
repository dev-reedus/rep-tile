import { RelatedExercises } from "../exercises/RelatedExercises.tsx";
import { canonicalId } from "@reptile/exercise-data";
import { timedText } from "../workout/setLabels.ts";
import {
  fromKg,
  liftTrend,
  recordsByReps,
  type ExerciseKind,
  type PrType,
  type StatsSet,
  type WeightUnit,
} from "@reptile/shared";
import { Link, useParams, useRouter } from "@tanstack/react-router";
import type { TFunction } from "i18next";
import { lazy, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";
import { CATALOG_BY_ID, SEEDS_BY_ID } from "@reptile/exercise-data";
import { ChevronLeftIcon, InfoIcon } from "../../components/icons.tsx";
import { MuscleMap } from "../../components/MuscleMap.tsx";
import { DelayedSkeleton } from "../../components/DelayedSkeleton.tsx";
import { EmptyMessage, EmptyState } from "../../components/EmptyState.tsx";
import { isLanguage } from "../../i18n/language.ts";
import { HowToSheet } from "../exercises/HowToSheet.tsx";
import { ExerciseAnimation } from "../../components/ExerciseMedia.tsx";
import { exerciseDisplayName } from "../exercises/names.ts";
import { formatRecordValue } from "../history/format.ts";
import { setLabels, setWeightText } from "../workout/setLabels.ts";
import {
  currentRecords,
  metricsFor,
  points,
  recordHistory,
  type Metric,
  type Point,
  type ProgressSession,
} from "./progressData.ts";
import { useExerciseProgress } from "./queries.ts";
import { RANGES, defaultRange, inRange, type Range } from "./ranges.ts";

function ChartSkeleton() {
  return (
    <div style={{ height: CHART_HEIGHT }}>
      <DelayedSkeleton>
        <div
          className="flex flex-col justify-between rounded-2xl bg-surface p-5"
          style={{ height: CHART_HEIGHT }}
        >
          {[0, 1, 2, 3, 4].map((id) => (
            <div key={id} className="h-px bg-muted/25" />
          ))}
        </div>
      </DelayedSkeleton>
    </div>
  );
}

const ProgressChart = lazy(() => import("./ProgressChart.tsx"));

const PAGE = 20;
const CHART_HEIGHT = 220;

const PR_OF: Record<Exclude<Metric, "volume">, PrType> = {
  e1rm: "max_e1rm",
  topSet: "max_weight",
  reps: "max_reps",
  addedLoad: "max_added_load",
};

/** "Dec 8", with the year when it isn't this year. */
function shortDate(localDate: string, locale: string, now: Date): string {
  const date = new Date(`${localDate}T00:00:00Z`);
  const sameYear = date.getUTCFullYear() === now.getFullYear();
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
    timeZone: "UTC",
  }).format(date);
}

/** A metric value for display: weights in `unit`, reps as a count. */
function valueText(
  metric: Metric,
  value: number,
  unit: WeightUnit,
  kind: ExerciseKind,
  locale: string,
): string {
  if (metric === "volume") {
    const n = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
    return `${n.format(fromKg(value, unit))} ${unit}`;
  }
  return formatRecordValue({ type: PR_OF[metric], value }, unit, kind, locale);
}

/** "1 100×5 · 2 100×5", as History shows sets. */
function setsText(
  sets: readonly StatsSet[],
  unit: WeightUnit,
  kind: ExerciseKind,
  locale: string,
): string {
  const labels = setLabels(sets);
  return sets
    .map(
      (s, i) =>
        `${labels[i] ?? ""} ${s.duration_sec != null ? timedText(s) : setWeightText(s, unit, kind, locale) + "×" + String(s.reps ?? 0)}`,
    )
    .join(" · ");
}

function chartSummary(
  t: TFunction,
  metric: Metric,
  range: Range,
  shown: readonly Point[],
  text: (v: number) => string,
  number: (v: number) => string,
): string {
  const first = shown[0];
  const last = shown.at(-1);
  if (first === undefined || last === undefined) return "";
  return t("progress.summary", {
    metric: t(`progress.metric.${metric}`),
    range: t(`progress.rangeName.${range}`),
    from: number(first.value),
    to: text(last.value),
    count: shown.length,
  });
}

function RadioGroup<T extends string>({
  label,
  name,
  options,
  value,
  optionLabel,
  optionText,
  onChange,
}: {
  label: string;
  name: string;
  options: readonly T[];
  value: T;
  optionLabel: (o: T) => string;
  optionText: (o: T) => string;
  onChange: (o: T) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="flex flex-wrap gap-1 rounded-xl bg-surface p-1"
    >
      {options.map((o) => (
        <label
          key={o}
          className="flex min-h-11 min-w-11 flex-1 cursor-pointer items-center justify-center rounded-lg px-3 text-sm font-medium has-[:checked]:bg-accent has-[:checked]:text-bg has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent"
        >
          <input
            type="radio"
            name={name}
            className="sr-only"
            aria-label={optionLabel(o)}
            checked={o === value}
            onChange={() => {
              onChange(o);
            }}
          />
          <span aria-hidden="true">{optionText(o)}</span>
        </label>
      ))}
    </div>
  );
}

function Body({
  kind,
  unit,
  sessions,
}: {
  kind: ExerciseKind;
  unit: WeightUnit;
  sessions: ProgressSession[];
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const [now] = useState(() => new Date());
  const metrics = metricsFor(kind, sessions);
  const [metricChoice, setMetric] = useState<Metric | null>(null);
  // Open on the first metric that has something to draw.
  const metric =
    metricChoice !== null && metrics.includes(metricChoice)
      ? metricChoice
      : (metrics.find((m) => points(m, sessions).length > 0) ??
        metrics[0] ??
        "reps");
  const all = points(metric, sessions);
  const [rangeChoice, setRange] = useState<Range | null>(null);
  const range = rangeChoice ?? defaultRange(all, now);
  const shown = inRange(all, range, now);
  const [selected, setSelected] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);

  const text = (v: number) => valueText(metric, v, unit, kind, locale);
  const number = (v: number) =>
    new Intl.NumberFormat(locale, {
      maximumFractionDigits: metric === "volume" ? 0 : 2,
    }).format(metric === "reps" ? v : fromKg(v, unit));
  const date = (d: string) => shortDate(d, locale, now);
  const byId = new Map(sessions.map((s) => [s.workoutId, s]));
  const chosen = selected === null ? undefined : byId.get(selected);
  const trend =
    kind === "weighted"
      ? liftTrend(
          points(
            "e1rm",
            sessions.filter((s) => !s.inProgress),
          ),
        )
      : null;
  const bests = currentRecords(kind, sessions);
  const repRecords = recordsByReps(sessions, kind);
  const beaten = recordHistory(kind, sessions);
  const newestFirst = [...sessions].reverse();

  const recordValue = (type: PrType, value: number) =>
    formatRecordValue({ type, value }, unit, kind, locale);
  const repsOf = (workoutId: string, setId: string) =>
    byId.get(workoutId)?.sets.find((s) => s.id === setId)?.reps ?? null;

  return (
    <>
      {!sessions.some((session) =>
        session.sets.some((s) => s.duration_sec != null),
      ) && (
        <>
          {bests.length > 0 && (
            <section
              aria-label={t("progress.best")}
              className="rounded-2xl bg-surface p-3"
            >
              <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-3 gap-y-1">
                {bests.map((r) => {
                  const reps =
                    r.type === "max_weight"
                      ? repsOf(r.workoutId, r.setId)
                      : null;
                  return (
                    <div key={r.type} className="contents">
                      <dt className="text-sm text-muted">
                        {t(`progress.bests.${r.type}`)}
                      </dt>
                      <dd className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <span className="font-semibold tabular-nums">
                          {recordValue(r.type, r.value)}
                          {reps === null ? "" : ` × ${String(reps)}`}
                        </span>
                        <span className="text-sm text-muted">
                          {date(r.localDate)}
                        </span>
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </section>
          )}

          {trend && (
            <section
              aria-label={t("progress.trend.title")}
              className="space-y-1 rounded-2xl bg-surface p-3"
            >
              <h2 className="font-semibold">
                {t(`progress.trend.${trend.status}`)}
              </h2>
              <p className="text-sm text-muted">
                {t("progress.trend.reason", {
                  count: trend.count,
                  rate: new Intl.NumberFormat(locale, {
                    style: "percent",
                    signDisplay: "exceptZero",
                    maximumFractionDigits: 2,
                  }).format(trend.percent / 100),
                })}
              </p>
              {trend.plateauDays !== null && (
                <p className="text-sm">
                  {t("progress.trend.plateau", { days: trend.plateauDays })}
                </p>
              )}
            </section>
          )}

          <RadioGroup
            label={t("progress.metricLabel")}
            name="progress-metric"
            options={metrics}
            value={metric}
            optionLabel={(m) => t(`progress.metric.${m}`)}
            optionText={(m) => t(`progress.metric.${m}`)}
            onChange={(m) => {
              setMetric(m);
              setRange(null);
              setSelected(null);
            }}
          />
          <RadioGroup
            label={t("progress.rangeLabel")}
            name="progress-range"
            options={RANGES}
            value={range}
            optionLabel={(r) => t(`progress.rangeName.${r}`)}
            optionText={(r) => t(`progress.range.${r}`)}
            onChange={(r) => {
              setRange(r);
              setSelected(null);
            }}
          />

          {shown.length === 0 ? (
            <p
              className="flex items-center justify-center text-muted"
              style={{ height: CHART_HEIGHT }}
            >
              {t("progress.noData")}
            </p>
          ) : (
            <Suspense fallback={<ChartSkeleton />}>
              <ProgressChart
                points={shown}
                metric={metric}
                unit={unit}
                locale={locale}
                selected={selected}
                onSelect={setSelected}
                label={chartSummary(t, metric, range, shown, text, number)}
                keysHint={t("progress.chartKeys")}
              />
            </Suspense>
          )}
          <p aria-live="polite" className="min-h-6 text-sm tabular-nums">
            {chosen === undefined
              ? ""
              : `${date(chosen.localDate)} · ${setsText(chosen.sets, unit, kind, locale)}`}
          </p>
        </>
      )}
      {repRecords.length > 0 && (
        <details className="rounded-2xl bg-surface px-3">
          <summary className="min-h-11 cursor-pointer py-3 font-semibold">
            {t("progress.byReps")}
          </summary>
          <dl className="divide-y divide-border pb-2 tabular-nums">
            {repRecords.map(({ reps, value, workoutId }) => {
              const session = byId.get(workoutId);
              if (!session) return null;
              return (
                <div
                  key={reps}
                  className="flex flex-wrap items-baseline gap-x-3 py-2"
                >
                  <dt className="min-w-16">
                    {t("progress.repCount", { count: reps })}
                  </dt>
                  <dd className="flex flex-1 flex-wrap items-baseline justify-between gap-x-3">
                    <span className="font-semibold">
                      {recordValue(
                        kind === "weighted" ? "max_weight" : "max_added_load",
                        value,
                      )}
                    </span>
                    <time
                      className="text-sm text-muted"
                      dateTime={session.localDate}
                    >
                      {date(session.localDate)}
                    </time>
                  </dd>
                </div>
              );
            })}
          </dl>
        </details>
      )}
      {beaten.length > 0 && (
        <section className="flex flex-col gap-1">
          <h2 className="font-semibold">{t("progress.records")}</h2>
          <ul
            aria-label={t("progress.records")}
            className="flex flex-col gap-1"
          >
            {beaten.map((r) => (
              <li key={`${r.workoutId}-${r.type}`} className="flex gap-2">
                <span aria-hidden="true" className="text-accent">
                  ★
                </span>
                <span className="text-muted">{date(r.localDate)}</span>
                <span>
                  {t("progress.recordLine", {
                    type: t(`history.prType.${r.type}`),
                    value: recordValue(r.type, r.value),
                    previous: recordValue(r.type, r.previous ?? 0),
                  })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-1">
        <h2 className="font-semibold">{t("progress.history")}</h2>
        <ul aria-label={t("progress.history")} className="flex flex-col gap-1">
          {newestFirst.slice(0, limit).map((s) => {
            const line = (
              <>
                <span className="shrink-0 text-muted">{date(s.localDate)}</span>
                <span className="min-w-0 flex-1 break-words tabular-nums">
                  {setsText(s.sets, unit, kind, locale)}
                </span>
              </>
            );
            return (
              <li key={s.workoutId}>
                {s.inProgress ? (
                  <div className="flex min-h-11 flex-wrap items-center gap-x-3 rounded-xl bg-surface px-3 py-2">
                    {line}
                    <span className="text-sm font-semibold text-accent">
                      {t("progress.inProgress")}
                    </span>
                  </div>
                ) : (
                  <Link
                    to="/history/$workoutId"
                    params={{ workoutId: s.workoutId }}
                    className="flex min-h-11 items-center gap-3 rounded-xl bg-surface px-3 py-2"
                  >
                    {line}
                    <span aria-hidden="true" className="text-muted">
                      ›
                    </span>
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
        {newestFirst.length > limit && (
          <button
            type="button"
            className="min-h-11 rounded-xl text-accent"
            onClick={() => {
              setLimit((n) => n + PAGE);
            }}
          >
            {t("progress.showMore")}
          </button>
        )}
      </section>
    </>
  );
}

/** One exercise: bests, a chart over time, records beaten, every session. */
export function ExerciseProgressPage() {
  const { exerciseId } = useParams({ from: "/exercises/$exerciseId" });
  const { t, i18n } = useTranslation();
  const lang = isLanguage(i18n.language) ? i18n.language : "en";
  const router = useRouter();
  // Back returns to wherever the person came from; opened directly, it goes
  // to the Exercises tab and says so.
  const [canGoBack] = useState(() => router.history.canGoBack());
  const [howTo, setHowTo] = useState(false);
  const { data } = useExerciseProgress(exerciseId);

  if (data === undefined)
    return (
      <div className="mx-auto max-w-2xl p-4">
        <ChartSkeleton />
      </div>
    );
  if (data === null) {
    return (
      <EmptyState
        pose="search"
        title={t("progress.notFound")}
        body={t("progress.notFoundBody")}
        action={
          <Link to="/exercises" className="action action-primary items-center">
            {t("nav.exercises")}
          </Link>
        }
      />
    );
  }
  const name = exerciseDisplayName(data.exercise, lang);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-3 p-4">
      <header className="flex items-center gap-2">
        <Link
          to="/exercises"
          activeOptions={{ exact: true }}
          className="flex min-h-11 shrink-0 items-center gap-1 rounded-lg pr-3 text-accent"
          onClick={(e) => {
            if (canGoBack) {
              e.preventDefault();
              router.history.back();
            }
          }}
        >
          <ChevronLeftIcon />
          {canGoBack ? t("common.back") : t("nav.exercises")}
        </Link>
      </header>
      <div className="flex items-start gap-2">
        <h1 className="min-w-0 flex-1 text-2xl font-bold break-words">
          {name}
        </h1>
        {/* A custom exercise has no cues: the sheet would repeat the page. */}
        {SEEDS_BY_ID.has(data.exercise.id) && (
          <button
            type="button"
            aria-label={t("howTo.open", { name })}
            onClick={() => {
              setHowTo(true);
            }}
            className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-accent"
          >
            <InfoIcon />
          </button>
        )}
      </div>
      {howTo && (
        <HowToSheet
          exercise={data.exercise}
          lang={lang}
          onClose={() => {
            setHowTo(false);
          }}
        />
      )}
      {/* Side by side: stacked, the two would push the history off a phone screen. */}
      <div className="flex items-center justify-center gap-3">
        {CATALOG_BY_ID.get(canonicalId(data.exercise.id))?.media && (
          <div className="min-w-0 flex-1 basis-1/2">
            <ExerciseAnimation exercise={data.exercise} name={name} />
          </div>
        )}
        <MuscleMap
          primary={data.exercise.primary_muscles}
          secondary={data.exercise.secondary_muscles}
          on="bg"
          className="w-[235px] max-w-[50%] min-w-0 shrink"
        />
      </div>
      {data.sessions.length === 0 ? (
        <EmptyMessage pose="progress">{t("progress.empty")}</EmptyMessage>
      ) : (
        <Body kind={data.kind} unit={data.unit} sessions={data.sessions} />
      )}
      <RelatedExercises id={data.exercise.id} lang={lang} />
    </div>
  );
}
