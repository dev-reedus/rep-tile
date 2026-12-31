import {
  MuscleSchema,
  muscleSets,
  trainingFrequency,
  trainingPeriod,
  type TrainingPeriod,
} from "@reptile/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { MuscleMap } from "../../components/MuscleMap.tsx";
import { Popup } from "../../components/Popup.tsx";
import { DelayedSkeleton } from "../../components/DelayedSkeleton.tsx";
import { finishedWorkouts } from "../../db/queries.ts";
import { useDbQuery } from "../../db/react/hooks.ts";
import { localDate } from "../workout/startWorkout.ts";

function Breakdown({ start, end }: { start: string; end: string }) {
  const { t, i18n } = useTranslation();
  const { data: result } = useDbQuery(
    async (ctx) => {
      const workouts = await finishedWorkouts(ctx, start, end);
      return {
        data: muscleSets(workouts.flatMap((w) => w.exercises)),
        frequency: trainingFrequency(workouts),
      };
    },
    [start, end],
  );
  if (!result)
    return (
      <DelayedSkeleton>
        <div className="h-48 rounded-2xl bg-bg" />
      </DelayedSkeleton>
    );
  const { data, frequency } = result;
  if (!data.size)
    return (
      <p className="py-8 text-center text-muted" role="status">
        {t("history.muscleSets.empty")}
      </p>
    );
  const fmt = new Intl.NumberFormat(i18n.language);
  const max = Math.max(...data.values());
  const entries = [...data].sort(
    ([a, x], [b, y]) =>
      y - x ||
      t(`muscles.${a}`).localeCompare(t(`muscles.${b}`), i18n.language),
  );
  const intensity = new Map(entries.map(([m, n]) => [m, n / max]));
  const untrained = MuscleSchema.options.filter((m) => !data.has(m));
  return (
    <>
      <p className="text-center text-lg font-semibold">
        {t("history.muscleSets.trainingDays")} · {frequency.days}
      </p>
      <MuscleMap
        primary={[...data.keys()]}
        secondary={[]}
        intensity={intensity}
        decorative
        className="mx-auto w-48 max-w-full"
      />
      <p className="text-sm text-muted">{t("history.muscleSets.explain")}</p>
      <dl className="grid gap-3">
        {entries.map(([m, n]) => (
          <div
            key={m}
            className="grid grid-cols-[1fr_auto] items-baseline gap-x-2 gap-y-1"
          >
            <dt>
              <span>{t(`muscles.${m}`)}</span>{" "}
              <span className="text-sm text-muted">
                ·{" "}
                {t("history.muscleSets.days", {
                  count: frequency.byMuscle.get(m) ?? 0,
                })}
              </span>
            </dt>
            <dd className="font-semibold tabular-nums">{fmt.format(n)}</dd>
            <div
              aria-hidden
              className="col-span-2 h-2 overflow-hidden rounded-full bg-bg"
            >
              <div
                className="h-full rounded-full bg-accent"
                style={{ width: String((100 * n) / max) + "%" }}
              />
            </div>
          </div>
        ))}
      </dl>
      {untrained.length > 0 && (
        <div className="rounded-2xl bg-bg p-3 text-sm">
          <h3 className="font-semibold">{t("history.muscleSets.none")}</h3>
          <p className="mt-1 text-muted">
            {untrained.map((m) => t(`muscles.${m}`)).join(" · ")}
          </p>
        </div>
      )}
    </>
  );
}

function MuscleSheet({ close }: { close: () => void }) {
  const { t, i18n } = useTranslation();
  const [today] = useState(() =>
    localDate(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone),
  );
  const [period, setPeriod] = useState<TrainingPeriod>("week");
  const [day, setDay] = useState(today);
  const { start, end } = trainingPeriod(day, period);
  const current = end > today;
  const fmt = new Intl.DateTimeFormat(i18n.language, {
    timeZone: "UTC",
    year: "numeric",
    month: period === "month" ? "long" : "short",
    ...(period === "week" ? { day: "numeric" } : {}),
  });
  const label =
    period === "month"
      ? fmt.format(new Date(start))
      : fmt.formatRange(new Date(start), new Date(Date.parse(end) - 86400000));
  const nav =
    "size-[48px] rounded-full bg-bg text-[28px] leading-none text-accent disabled:opacity-35";
  return (
    <Popup size="form" label={t("history.muscleSets.title")} onClose={close}>
      <div className="flex flex-col gap-3 p-[12px] [overflow-wrap:anywhere]">
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <h2 className="text-xl font-bold">{t("history.muscleSets.title")}</h2>
          <button
            type="button"
            className="min-h-11 font-medium text-accent"
            onClick={close}
          >
            {t("auth.close")}
          </button>
        </div>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-1 rounded-2xl bg-bg p-1">
          {(["week", "month"] as const).map((mode) => (
            <button
              type="button"
              key={mode}
              aria-pressed={period === mode}
              className="min-h-11 rounded-xl font-semibold aria-pressed:bg-accent aria-pressed:text-bg"
              onClick={() => {
                setPeriod(mode);
              }}
            >
              {t(`history.muscleSets.${mode}`)}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1 text-center">
          <button
            type="button"
            className={nav}
            aria-label={t("history.muscleSets.previous")}
            onClick={() => {
              setDay(trainingPeriod(day, period, -1).start);
            }}
          >
            ‹
          </button>
          <div aria-live="polite" className="font-medium">
            {label}
          </div>
          <button
            type="button"
            className={nav}
            disabled={current}
            aria-label={t("history.muscleSets.next")}
            onClick={() => {
              setDay(trainingPeriod(end, period).end > today ? today : end);
            }}
          >
            ›
          </button>
        </div>
        {!current && (
          <button
            type="button"
            className="min-h-11 text-accent"
            onClick={() => {
              setDay(today);
            }}
          >
            {t("history.muscleSets.current")}
          </button>
        )}
        <Breakdown key={start + end} start={start} end={end} />
      </div>
    </Popup>
  );
}

export function MuscleSetsButton() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        className="action action-tonal max-w-full [overflow-wrap:anywhere]"
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true);
        }}
      >
        {t("history.muscleSets.title")}
      </button>
      {open && (
        <MuscleSheet
          close={() => {
            setOpen(false);
          }}
        />
      )}
    </>
  );
}
