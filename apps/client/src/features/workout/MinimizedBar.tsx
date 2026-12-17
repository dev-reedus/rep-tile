import type { Workout } from "@reptile/shared";
import { useTranslation } from "react-i18next";
import { secondsLeft } from "../rest/RestBar.tsx";
import { useRest } from "../rest/RestProvider.tsx";
import { formatRest } from "../rest/restTimer.ts";
import { useNow } from "./useNow.ts";
import { useWorkoutNav } from "./WorkoutNav.tsx";
import { WorkoutTimer } from "./WorkoutTimer.tsx";

/** Slim bar for a minimized workout; tap to reopen. */
export function MinimizedBar({ workout }: { workout: Workout }) {
  const { t } = useTranslation();
  const nav = useWorkoutNav();
  return (
    <button
      type="button"
      aria-label={t("workout.open")}
      onClick={nav.open}
      className="panel-enter flex min-h-12 w-full items-center gap-3 border-t border-border bg-surface px-4 text-left"
    >
      <span className="h-2 w-2 rounded-full bg-accent" aria-hidden />
      <span className="min-w-0 flex-1 truncate font-medium">
        {workout.title ?? t("workout.title")}
      </span>
      <RestOrElapsed workout={workout} />
    </button>
  );
}

/** The rest left while one runs, else the workout's elapsed time. */
function RestOrElapsed({ workout }: { workout: Workout }) {
  const { t } = useTranslation();
  const rest = useRest();
  const now = useNow(250);
  if (rest.state === null)
    return (
      <WorkoutTimer startedAt={workout.started_at} className="text-muted" />
    );
  return (
    <span className="font-medium text-accent tabular-nums">
      {t("rest.title")} {formatRest(secondsLeft(rest.state, now))}
    </span>
  );
}
