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

const control = "action min-w-11 shrink-0 px-3 tabular-nums";

/** The running rest, shown in the workout surface above Finish. */
export function RestBar() {
  const { t, i18n } = useTranslation();
  const rest = useRest();
  const now = useNow(250);
  const reduced = usePrefersReducedMotion();
  const state = rest.state;

  return (
    <>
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
          {/* Large text or a wide font: Skip moves under the time rather
              than off the screen. The name only takes what is left. */}
          <div className="flex flex-wrap items-center gap-2">
            <Progress state={state} now={now} reduced={reduced} />
            <RestTime state={state} now={now} locale={i18n.language} />
            <span className="min-w-0 flex-1 basis-0 truncate text-sm text-muted">
              {state.exerciseName}
            </span>
            <button
              type="button"
              className={`${control} action-tonal ml-auto`}
              onClick={() => {
                rest.skip();
              }}
            >
              {t("rest.skip")}
            </button>
          </div>
          {/* One row at any text size: it scrolls sideways rather than grow. */}
          <div className="-mx-3 flex gap-2 overflow-x-auto px-3">
            <button
              type="button"
              aria-label={t("rest.minus")}
              className={`${control} bg-raised`}
              onClick={() => {
                rest.adjust(-15);
              }}
            >
              −15
            </button>
            <button
              type="button"
              aria-label={t("rest.plus")}
              className={`${control} bg-raised`}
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
                className={`${control} border border-border text-muted`}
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
  const fraction =
    state.durationSec > 0 ? Math.min(1, left / state.durationSec) : 0;
  return (
    <svg
      aria-hidden="true"
      className="size-8 shrink-0 -rotate-90"
      viewBox="0 0 32 32"
      fill="none"
      strokeWidth="4"
    >
      <circle cx="16" cy="16" r="13" className="stroke-border" />
      <circle
        data-rest-progress
        cx="16"
        cy="16"
        r="13"
        pathLength="100"
        strokeDasharray="100"
        strokeDashoffset={(1 - fraction) * 100}
        strokeLinecap="round"
        className={`stroke-accent ${reduced ? "" : "transition-[stroke-dashoffset] duration-300 ease-linear"}`}
      />
    </svg>
  );
}
