import { useTranslation } from "react-i18next";
import { usePrefersReducedMotion } from "../../platform/usePrefersReducedMotion.ts";
import { useNow } from "../workout/useNow.ts";
import { useRest } from "./RestProvider.tsx";
import { formatRest, remainingMs, type RestState } from "./restTimer.ts";

/** Seconds left, never counted from before the rest started. */
export function secondsLeft(state: RestState, now: number): number {
  // `now` may predate a rest that just started.
  const at = Math.max(now, new Date(state.startedAt).getTime());
  return Math.ceil(remainingMs(state, new Date(at)) / 1000);
}

// Intl.DurationFormat isn't in the ES2022 lib types yet; absent on older engines.
const DurationFormat = (
  Intl as unknown as {
    DurationFormat?: new (
      locale: string,
      options: { style: "long" },
    ) => { format(d: { minutes: number; seconds: number }): string };
  }
).DurationFormat;

/** "2 minutes, 45 seconds", rounded up to 15 s so it changes rarely. */
function spoken(sec: number, locale: string): string {
  const s = Math.ceil(sec / 15) * 15;
  const minutes = Math.floor(s / 60);
  const seconds = s % 60;
  if (DurationFormat !== undefined) {
    return new DurationFormat(locale, { style: "long" }).format({
      minutes,
      seconds,
    });
  }
  return formatRest(s);
}

const control =
  "min-h-11 min-w-11 rounded-xl border border-border px-3 font-medium tabular-nums";

/** The running rest, shown in the workout surface above Finish. */
export function RestBar() {
  const { t, i18n } = useTranslation();
  const rest = useRest();
  const now = useNow(250);
  const reduced = usePrefersReducedMotion();
  const state = rest.state;

  return (
    <>
      <div role="status" className="sr-only">
        {rest.over ? t("rest.over") : ""}
      </div>
      {rest.over && state === null && (
        <div
          aria-hidden="true"
          className="border-t border-border bg-accent/15 p-3 text-center text-lg font-semibold text-accent"
        >
          {t("rest.over")}
        </div>
      )}
      {state !== null && (
        <section
          aria-label={t("rest.title")}
          className="flex flex-col gap-2 border-t border-border px-3 pt-2 pb-3"
        >
          <div className="flex items-center gap-3">
            <RestTime state={state} now={now} locale={i18n.language} />
            <span className="min-w-0 flex-1 truncate text-sm text-muted">
              {state.exerciseName}
            </span>
            <button
              type="button"
              className={`${control} shrink-0 text-accent`}
              onClick={() => {
                rest.skip();
              }}
            >
              {t("rest.skip")}
            </button>
          </div>
          <Progress state={state} now={now} reduced={reduced} />
          {/* One row at any text size: it scrolls sideways rather than grow. */}
          <div className="-mx-3 flex gap-2 overflow-x-auto px-3">
            <button
              type="button"
              aria-label={t("rest.minus")}
              className={`${control} shrink-0`}
              onClick={() => {
                rest.adjust(-15);
              }}
            >
              −15
            </button>
            <button
              type="button"
              aria-label={t("rest.plus")}
              className={`${control} shrink-0`}
              onClick={() => {
                rest.adjust(15);
              }}
            >
              +15
            </button>
            {rest.recent.map((sec) => (
              <button
                key={sec}
                type="button"
                aria-label={t("rest.chip", { time: formatRest(sec) })}
                className={`${control} shrink-0 text-muted`}
                onClick={() => {
                  rest.restart(sec);
                }}
              >
                {formatRest(sec)}
              </button>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function RestTime({
  state,
  now,
  locale,
}: {
  state: RestState;
  now: number;
  locale: string;
}) {
  const { t } = useTranslation();
  const left = secondsLeft(state, now);
  return (
    <span
      role="timer"
      aria-live="off"
      aria-label={t("rest.left", { time: spoken(left, locale) })}
      className="shrink-0 text-2xl font-semibold tabular-nums"
    >
      <span aria-hidden="true">{formatRest(left)}</span>
    </span>
  );
}

function Progress({
  state,
  now,
  reduced,
}: {
  state: RestState;
  now: number;
  reduced: boolean;
}) {
  const left = secondsLeft(state, now);
  const done = state.durationSec === 0 ? 1 : 1 - left / state.durationSec;
  return (
    <div
      aria-hidden="true"
      className="h-1 overflow-hidden rounded-full bg-border"
    >
      <div
        data-rest-progress
        className={`h-full rounded-full bg-accent ${reduced ? "" : "transition-[width] duration-300 ease-linear"}`}
        style={{ width: `${String(Math.round(Math.min(1, done) * 100))}%` }}
      />
    </div>
  );
}
