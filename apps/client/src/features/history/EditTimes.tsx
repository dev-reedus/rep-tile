import type { Workout } from "@reptile/shared";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  fromLocalInput,
  shiftStart,
  toLocalInput,
  validateWorkoutTimes,
  type TimesError,
  type WorkoutTimes,
} from "./times.ts";

/** Start and end of a finished workout; valid changes are saved at once. */
export function EditTimes({
  workout,
  activeStartedAt,
  onSave,
}: {
  workout: Workout;
  /** The in-progress workout's start, if there is one. */
  activeStartedAt: string | null;
  onSave: (times: WorkoutTimes) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const tz = workout.timezone;
  const [start, setStart] = useState(() =>
    toLocalInput(workout.started_at, tz),
  );
  const [end, setEnd] = useState(() =>
    toLocalInput(workout.ended_at ?? workout.started_at, tz),
  );
  const [error, setError] = useState<TimesError | "invalid" | null>(null);

  const attempt = (times: WorkoutTimes | null) => {
    if (times === null) {
      setError("invalid");
      return;
    }
    const why = validateWorkoutTimes(times, {
      now: new Date(),
      activeStartedAt,
    });
    setError(why);
    if (why === null) onSave(times);
  };

  const errorId = `${id}-error`;
  const field = "min-h-11 rounded-lg border border-border bg-bg px-2";
  const described =
    error === null ? {} : { "aria-describedby": errorId, "aria-invalid": true };

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-3">
        <label className="flex min-w-0 flex-col text-sm text-muted">
          {t("history.edit.start")}
          <input
            type="datetime-local"
            className={`${field} w-full min-w-0 text-base text-text`}
            value={start}
            {...described}
            onChange={(e) => {
              setStart(e.target.value);
              const iso = fromLocalInput(e.target.value, tz);
              if (iso === null) {
                attempt(null);
                return;
              }
              const times = shiftStart(workout, iso);
              setEnd(toLocalInput(times.endedAt, tz));
              attempt(times);
            }}
          />
        </label>
        <label className="flex min-w-0 flex-col text-sm text-muted">
          {t("history.edit.end")}
          <input
            type="datetime-local"
            className={`${field} w-full min-w-0 text-base text-text`}
            value={end}
            {...described}
            onChange={(e) => {
              setEnd(e.target.value);
              const iso = fromLocalInput(e.target.value, tz);
              // An untouched Start keeps its exact stored instant (seconds,
              // and the right hour when clocks go back).
              const startIso =
                start === toLocalInput(workout.started_at, tz)
                  ? workout.started_at
                  : fromLocalInput(start, tz);
              attempt(
                iso === null || startIso === null
                  ? null
                  : { startedAt: startIso, endedAt: iso },
              );
            }}
          />
        </label>
      </div>
      {error !== null && (
        <p id={errorId} role="alert" className="text-sm text-danger">
          {t(
            error === "invalid"
              ? "history.edit.errors.invalid"
              : `history.edit.errors.${error}`,
          )}
        </p>
      )}
    </div>
  );
}
