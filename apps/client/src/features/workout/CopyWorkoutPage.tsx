import { exerciseKindOf, type Workout, type WorkoutSet } from "@reptile/shared";
import { Link } from "@tanstack/react-router";
import type { TFunction } from "i18next";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  compareMonths,
  monthOf,
  todayIso,
  type IsoDay,
} from "../../components/calendar.ts";
import { MonthCalendar } from "../../components/MonthCalendar.tsx";
import { useDbAction, useDbQuery } from "../../db/react/hooks.ts";
import { isLanguage } from "../../i18n/language.ts";
import { exerciseDisplayName } from "../exercises/names.ts";
import {
  copyPreview,
  firstAndLastWorkoutDay,
  workoutDaysInMonth,
  workoutsOnDay,
} from "./copyQueries.ts";
import { deviceTimeZone, startFromWorkout } from "./startWorkout.ts";
import { useActiveWorkout } from "./useActiveWorkout.ts";
import { formatWeight } from "./weight.ts";
import { useWorkoutNav } from "./WorkoutNav.tsx";

/** "3 × 5 @ 80 kg" when the working sets match, else "4 sets". */
export function setsSummary(
  sets: readonly WorkoutSet[],
  kind: ReturnType<typeof exerciseKindOf>,
  locale: string,
  t: TFunction,
): string {
  if (sets.length === 0) return t("workout.copy.emptySet");
  const working = sets.filter((s) => s.set_type !== "warmup");
  const [first] = working;
  const same =
    first !== undefined &&
    working.every(
      (s) =>
        s.weight_value === first.weight_value &&
        s.weight_unit === first.weight_unit &&
        s.reps === first.reps,
    );
  if (!same || first.reps === null)
    return t("workout.copy.setCount", { count: sets.length });
  const loaded = first.weight_value !== null && first.weight_value !== 0;
  const value = formatWeight(first.weight_value, kind, locale) || "–";
  return t("workout.copy.sets", {
    count: working.length,
    reps: first.reps,
    weight:
      loaded && kind === "weighted" ? `${value} ${first.weight_unit}` : value,
  });
}

const startTime = (w: Workout, locale: string) =>
  new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: w.timezone,
  }).format(new Date(w.started_at));

function Picker({ first, last }: { first: IsoDay; last: IsoDay }) {
  const { t, i18n } = useTranslation();
  const lang = isLanguage(i18n.language) ? i18n.language : "en";
  const [month, setMonth] = useState(() => monthOf(last));
  const [day, setDay] = useState<IsoDay>(last);
  const [chosen, setChosen] = useState<string | null>(null);
  const marked = useDbQuery(
    (ctx) => workoutDaysInMonth(ctx, month),
    [month.year, month.month],
  );
  const onDay = useDbQuery((ctx) => workoutsOnDay(ctx, day), [day]);
  const list = onDay.data ?? [];
  const only = list.length === 1 ? list[0] : undefined;
  const workoutId =
    only?.id ?? (list.some((w) => w.id === chosen) ? chosen : null);
  const preview = useDbQuery(
    (ctx) =>
      workoutId === null ? Promise.resolve(null) : copyPreview(ctx, workoutId),
    [workoutId],
  );
  const active = useActiveWorkout();
  const action = useDbAction();
  const nav = useWorkoutNav();

  const today = todayIso(new Date());
  const thisMonth = monthOf(today);
  const max =
    compareMonths(thisMonth, monthOf(last)) > 0 ? thisMonth : monthOf(last);
  const shown = preview.data ?? null;
  const running = (active.data ?? null) !== null;

  return (
    <>
      <MonthCalendar
        month={month}
        selected={day}
        marked={marked.data ?? new Map()}
        min={monthOf(first)}
        max={max}
        today={today}
        onMonthChange={setMonth}
        onSelect={(d) => {
          setDay(d);
          setChosen(null);
        }}
      />
      {list.length > 1 && (
        <div
          role="group"
          aria-label={t("workout.copy.pick")}
          className="flex flex-col gap-1"
        >
          <p className="text-sm text-muted" aria-hidden="true">
            {t("workout.copy.pick")}
          </p>
          {list.map((w) => (
            <button
              key={w.id}
              type="button"
              aria-pressed={w.id === workoutId}
              onClick={() => {
                setChosen(w.id);
              }}
              className="flex min-h-11 items-center gap-3 rounded-xl border border-border px-4 text-left aria-pressed:border-accent aria-pressed:text-accent"
            >
              <span className="tabular-nums text-muted">
                {startTime(w, lang)}
              </span>
              <span className="truncate font-medium">
                {w.title ?? t("workout.title")}
              </span>
            </button>
          ))}
        </div>
      )}
      {shown !== null && (
        <div className="flex flex-col gap-2 rounded-2xl bg-surface p-3">
          <h2 className="font-semibold">
            {shown.workout.title ?? t("workout.title")}
          </h2>
          <ul className="flex flex-col gap-1">
            {shown.lines.map(({ exercise, sets }, i) => (
              <li
                key={`${exercise.id}-${String(i)}`}
                className="flex justify-between gap-3"
              >
                <span className="min-w-0 truncate">
                  {exerciseDisplayName(exercise, lang)}
                </span>
                <span className="shrink-0 text-muted tabular-nums">
                  {setsSummary(
                    sets,
                    exerciseKindOf(exercise.equipment),
                    lang,
                    t,
                  )}
                </span>
              </li>
            ))}
          </ul>
          {running ? (
            <p className="text-sm text-muted">{t("routines.inProgress")}</p>
          ) : (
            <button
              type="button"
              disabled={action.pending}
              className="min-h-11 rounded-xl bg-accent px-5 font-semibold text-bg disabled:opacity-50"
              onClick={() => {
                action.run(
                  (ctx) =>
                    startFromWorkout(
                      ctx,
                      shown.workout.id,
                      new Date(),
                      deviceTimeZone(),
                    ),
                  nav.open,
                );
              }}
            >
              {t("workout.copy.start")}
            </button>
          )}
        </div>
      )}
    </>
  );
}

/** Pick a past workout on a calendar and start a copy of it. */
export function CopyWorkoutPage() {
  const { t } = useTranslation();
  const range = useDbQuery((ctx) => firstAndLastWorkoutDay(ctx), []);
  if (range.loading) return null;
  const data = range.data ?? null;
  return (
    <section
      aria-label={t("workout.copy.title")}
      className="mx-auto flex max-w-2xl flex-col gap-3 p-4"
    >
      <header className="flex items-center gap-2">
        <Link
          to="/workout"
          aria-label={t("nav.workout")}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted"
        >
          <span aria-hidden="true">←</span>
        </Link>
        <h1 className="min-w-0 flex-1 text-2xl font-bold">
          {t("workout.copy.title")}
        </h1>
      </header>
      {data === null ? (
        <p className="text-muted">{t("workout.copy.none")}</p>
      ) : (
        <Picker first={data.first} last={data.last} />
      )}
    </section>
  );
}
