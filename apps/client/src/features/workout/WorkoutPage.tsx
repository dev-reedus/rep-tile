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

const primary = "min-h-11 rounded-xl bg-accent px-5 font-semibold text-bg";

export function WorkoutPage() {
  const { t } = useTranslation();
  const active = useActiveWorkout();
  const action = useDbAction();
  const nav = useWorkoutNav();

  if (active.loading) return null;
  const workout = active.data ?? null;

  return (
    <div className="p-4 @3xl/page:p-8">
      <h1 className="text-2xl font-bold">{t("nav.workout")}</h1>
      {workout === null && <BackupReminder />}
      <div className="@3xl/page:mt-6 @3xl/page:grid @3xl/page:grid-cols-2 @3xl/page:items-start @3xl/page:gap-6">
        {workout !== null ? (
          <button
            type="button"
            onClick={nav.open}
            aria-label={t("workout.resume")}
            className="mt-4 flex min-h-16 w-full min-w-0 @3xl/page:mt-0 items-center gap-3 rounded-2xl bg-surface px-4 text-left"
          >
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{t("workout.resume")}</span>
              <span className="block truncate text-sm text-muted">
                {workout.title ?? t("workout.title")}
              </span>
            </span>
            <WorkoutTimer
              startedAt={workout.started_at}
              className="text-muted"
            />
          </button>
        ) : (
          <div className="@3xl/page:rounded-3xl @3xl/page:border @3xl/page:border-accent/20 @3xl/page:bg-linear-to-b @3xl/page:from-accent/10 @3xl/page:to-surface">
            <EmptyState
              title={t("workout.empty.title")}
              body={t("workout.empty.body")}
              action={
                <div className="flex flex-col items-center gap-2">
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
                    className="flex min-h-11 items-center rounded-xl px-5 font-medium text-accent"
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
