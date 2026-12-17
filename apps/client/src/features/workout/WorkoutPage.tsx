import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { EmptyState } from "../../components/EmptyState.tsx";
import { BackupReminder } from "../data/BackupReminder.tsx";
import { useDbAction } from "../../db/react/hooks.ts";
import { RoutineList } from "../routines/RoutineList.tsx";
import { deviceTimeZone, startEmptyWorkout } from "./startWorkout.ts";
import { useActiveWorkout } from "./useActiveWorkout.ts";
import { useWorkoutNav } from "./WorkoutNav.tsx";
import { WorkoutTimer } from "./WorkoutTimer.tsx";

const primary = "action action-primary min-h-13 w-full px-6 text-lg";

export function WorkoutPage() {
  const { t } = useTranslation();
  const active = useActiveWorkout();
  const action = useDbAction();
  const nav = useWorkoutNav();

  if (active.loading) return null;
  const workout = active.data ?? null;

  return (
    <div className="p-4 @3xl/page:p-8">
      <h1 className="page-title">{t("nav.workout")}</h1>
      {workout === null && <BackupReminder />}
      <div className="@3xl/page:mt-6 @3xl/page:grid @3xl/page:grid-cols-2 @3xl/page:items-start @3xl/page:gap-6">
        {workout !== null ? (
          <button
            type="button"
            onClick={nav.open}
            aria-label={t("workout.resume")}
            className="mt-4 flex min-h-16 w-full min-w-0 @3xl/page:mt-0 items-center gap-3 rounded-3xl bg-tonal px-4 text-left text-on-tonal"
          >
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{t("workout.resume")}</span>
              <span className="block truncate text-sm text-muted">
                {workout.title ?? t("workout.title")}
              </span>
            </span>
            <WorkoutTimer
              startedAt={workout.started_at}
              className="rounded-full bg-surface px-3 py-1 font-bold text-accent"
            />
          </button>
        ) : (
          <div className="mt-4 rounded-[var(--rt-sheet-radius)] bg-linear-to-b from-tonal/60 to-surface @3xl/page:mt-0">
            <EmptyState
              title={t("workout.empty.title")}
              body={t("workout.empty.body")}
              action={
                <div className="flex w-full max-w-xs flex-col items-center gap-2">
                  <button
                    type="button"
                    className={primary}
                    disabled={action.pending}
                    onClick={() => {
                      action.run(
                        (ctx) =>
                          startEmptyWorkout(ctx, new Date(), deviceTimeZone()),
                        nav.open,
                      );
                    }}
                  >
                    {t("workout.start")}
                  </button>
                  <Link
                    to="/workout/copy"
                    className="action action-tonal w-full"
                  >
                    {t("workout.copy.button")}
                  </Link>
                </div>
              }
            />
          </div>
        )}
        <RoutineList canStart={workout === null} />
      </div>
    </div>
  );
}
