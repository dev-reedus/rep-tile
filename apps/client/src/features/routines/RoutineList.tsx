import type { Routine } from "@reptile/shared";
import { Link } from "@tanstack/react-router";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { useDbAction, useDbQuery } from "../../db/react/hooks.ts";
import { isLanguage } from "../../i18n/language.ts";
import { exerciseDisplayName } from "../exercises/names.ts";
import { deviceTimeZone, startFromRoutine } from "../workout/startWorkout.ts";
import { useWorkoutNav } from "../workout/WorkoutNav.tsx";
import { useQueuedWrite } from "../../db/react/useQueuedWrite.ts";
import { useLayoutMode } from "../../shell/useLayoutMode.ts";
import { usePageUndo } from "../../shell/PageUndo.tsx";
import { deleteRoutine } from "./actions.ts";
import { NewRoutineSheet, StarterPlans } from "./NewRoutineSheet.tsx";
import { listRoutines } from "./queries.ts";

/** The user's routines on the Workout tab; Start only when no workout runs. */
export function RoutineList({ canStart }: { canStart: boolean }) {
  const { t, i18n } = useTranslation();
  const lang = isLanguage(i18n.language) ? i18n.language : "en";
  const desktop = useLayoutMode() === "desktop";
  const list = useDbQuery((ctx) => listRoutines(ctx), []);
  const action = useDbAction();
  const nav = useWorkoutNav();
  const offerUndo = usePageUndo();
  // Undo goes through the queue: it must not be dropped while Start runs.
  const queue = useQueuedWrite();
  const [sheet, setSheet] = useState(false);
  const headingId = useId();
  const openSheet = () => {
    setSheet(true);
  };

  const onAdded = (made: Routine[]) => {
    offerUndo(t("routines.added", { count: made.length }), () => {
      queue(async (ctx) => {
        for (const r of made) await deleteRoutine(ctx, r.id);
      });
    });
  };
  return (
    <section
      aria-labelledby={headingId}
      className="mt-6 flex min-w-0 flex-col gap-2 @3xl/page:mt-0 @3xl/page:gap-4"
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2 id={headingId} className="text-lg font-semibold">
          {t("routines.title")}
        </h2>
        <button
          type="button"
          aria-label={t("routines.new")}
          onClick={openSheet}
          className="min-h-11 rounded-xl px-3 font-medium text-accent"
        >
          + {t("routines.new")}
        </button>
      </div>
      {list.data?.length === 0 &&
        (desktop ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted">{t("routines.emptyPrompt")}</p>
            <StarterPlans inline onAdded={onAdded} />
          </div>
        ) : (
          <button
            type="button"
            onClick={openSheet}
            className="min-h-11 rounded-xl border border-dashed border-border px-4 text-left text-accent"
          >
            {t("routines.emptyPrompt")}
          </button>
        ))}
      <ul className="flex flex-col gap-2">
        {(list.data ?? []).map(({ routine, exercises }) => (
          <li
            key={routine.id}
            className="flex items-center gap-2 rounded-2xl bg-surface p-2"
          >
            <Link
              to="/workout/routines/$routineId"
              params={{ routineId: routine.id }}
              className="flex min-h-11 min-w-0 flex-1 flex-col justify-center px-2"
            >
              <span className="truncate font-semibold">{routine.name}</span>
              <span className="truncate text-sm text-muted">
                {exercises.map((e) => exerciseDisplayName(e, lang)).join(", ")}
              </span>
            </Link>
            {canStart && (
              <button
                type="button"
                aria-label={t("routines.startNamed", { name: routine.name })}
                disabled={action.pending}
                onClick={() => {
                  action.run(
                    (ctx) =>
                      startFromRoutine(
                        ctx,
                        routine.id,
                        new Date(),
                        deviceTimeZone(),
                      ),
                    nav.open,
                  );
                }}
                className="min-h-11 shrink-0 rounded-xl bg-accent px-4 font-semibold text-bg disabled:opacity-50"
              >
                {t("routines.start")}
              </button>
            )}
          </li>
        ))}
      </ul>
      {sheet && (
        <NewRoutineSheet
          onClose={() => {
            setSheet(false);
          }}
          onAdded={onAdded}
        />
      )}
    </section>
  );
}
