import type { Workout } from "@reptile/shared";
import { useTranslation } from "react-i18next";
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
      className="flex min-h-12 w-full items-center gap-3 border-t border-border bg-surface px-4 text-left"
    >
      <span className="h-2 w-2 rounded-full bg-accent" aria-hidden />
      <span className="flex-1 font-medium">{t("workout.title")}</span>
      <WorkoutTimer startedAt={workout.started_at} className="text-muted" />
    </button>
  );
}
