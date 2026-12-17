import { Link, useNavigate, useSearch } from "@tanstack/react-router";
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
import { NewRoutineSheet, StarterPlans } from "./NewRoutineSheet.tsx";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { softDeleteRow, restoreRow } from "../../db/repository.ts";
import { PlanSheet } from "./PlanSheet.tsx";
import {
  undoStarterPlan,
  type AddedPlan,
  listPlans,
  type PlanDetail,
} from "./plans.ts";
import { listRoutines } from "./queries.ts";

/** The user's routines on the Workout tab; Start only when no workout runs. */
export function RoutineList({ canStart }: { canStart: boolean }) {
  const { t, i18n } = useTranslation();
  const lang = isLanguage(i18n.language) ? i18n.language : "en";
  const desktop = useLayoutMode() === "desktop";
  const list = useDbQuery((ctx) => listRoutines(ctx), []);
  const plans = useDbQuery(listPlans, []);
  const selected = useSearch({ from: "/workout", select: (s) => s.plan });
  const navigate = useNavigate({ from: "/workout" });
  const setSelected = (id: string | null) => {
    if ((selected ?? null) === id) return;
    void navigate({
      search: (s) => ({ ...s, plan: id ?? undefined }),
      replace: true,
      resetScroll: false,
    });
  };
  const [draft, setDraft] = useState<PlanDetail | null | undefined>(undefined);
  const [deleting, setDeleting] = useState<PlanDetail | null>(null);
  const current = plans.data?.find((p) => p.id === selected);
  const available = list.data ?? [];
  const byId = new Map(available.map((item) => [item.routine.id, item]));
  const shown = current
    ? current.routineIds.flatMap((id) => byId.get(id) ?? [])
    : available;
  const action = useDbAction();
  const nav = useWorkoutNav();
  const offerUndo = usePageUndo();
  // Undo goes through the queue: it must not be dropped while Start runs.
  const queue = useQueuedWrite();
  const [sheet, setSheet] = useState<"new" | "starters" | null>(null);
  const headingId = useId();
  const openSheet = () => {
    setSheet("new");
  };

  const onAdded = (made: AddedPlan) => {
    setSelected(made.planId);
    offerUndo(t("routines.added", { count: made.routineIds.length }), () => {
      queue((ctx) => undoStarterPlan(ctx, made));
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
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            className="min-h-11 rounded-xl px-2 font-medium text-accent"
            aria-label={t("plans.new")}
            onClick={() => {
              setDraft(null);
            }}
          >
            + {t("plans.new")}
          </button>
          <button
            type="button"
            aria-label={t("routines.new")}
            onClick={openSheet}
            className="min-h-11 rounded-xl px-3 font-medium text-accent"
          >
            + {t("routines.new")}
          </button>
        </div>
      </div>
      {plans.data && plans.data.length > 0 && (
        <div
          role="group"
          aria-label={t("plans.title")}
          className="flex flex-wrap gap-2"
        >
          {[{ id: null, name: t("plans.all") }, ...plans.data].map((p) => (
            <button
              type="button"
              key={p.id ?? "all"}
              aria-pressed={(current?.id ?? null) === p.id}
              className="min-h-11 max-w-full rounded-full border border-border px-4 text-sm font-medium wrap-anywhere aria-pressed:border-accent aria-pressed:bg-accent/10 aria-pressed:text-accent"
              onClick={() => {
                setSelected(p.id);
              }}
            >
              {p.name}
            </button>
          ))}
        </div>
      )}
      {current && (
        <div className="flex flex-wrap items-center justify-between gap-1">
          <span className="text-sm text-muted">
            {t("routines.starters.hint", { count: shown.length })}
          </span>
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              className="min-h-11 px-2 text-sm font-medium text-accent"
              onClick={() => {
                setDraft(current);
              }}
            >
              {t("plans.edit")}
            </button>
            <button
              type="button"
              className="min-h-11 px-2 text-sm text-danger"
              onClick={() => {
                setDeleting(current);
              }}
            >
              {t("plans.delete")}
            </button>
          </div>
        </div>
      )}
      {current && shown.length === 0 && (
        <p className="text-muted">{t("plans.empty")}</p>
      )}
      {!current &&
        list.data?.length === 0 &&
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
        {shown.map(({ routine, exercises }, index) => (
          <li
            key={current ? String(index) + routine.id : routine.id}
            className="flex items-center gap-2 rounded-2xl bg-surface p-2"
          >
            {current && (
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent/15 text-sm text-accent">
                {index + 1}
              </span>
            )}
            <Link
              to="/workout/routines/$routineId"
              params={{ routineId: routine.id }}
              search={{ plan: current?.id }}
              className="flex min-h-11 min-w-0 flex-1 flex-col justify-center px-2"
            >
              <span className="truncate font-semibold">{routine.name}</span>
              <span className="truncate text-sm text-muted">
                {exercises.length === 0 && current
                  ? t("log.addExercise")
                  : exercises
                      .map((e) => exerciseDisplayName(e, lang))
                      .join(", ")}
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
      {(available.length > 0 || current) && (
        <button
          type="button"
          className="min-h-11 rounded-xl border border-dashed border-border px-4 font-medium text-accent"
          onClick={() => {
            setSheet("starters");
          }}
        >
          {t("plans.browse")}
        </button>
      )}
      {draft !== undefined && (
        <PlanSheet
          plan={draft}
          routines={available.map((item) => item.routine)}
          onClose={() => {
            setDraft(undefined);
          }}
          onSaved={(id) => {
            setDraft(undefined);
            setSelected(id);
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          danger
          title={t("plans.deleteTitle", { name: deleting.name })}
          body={t("plans.deleteBody")}
          cancelLabel={t("common.cancel")}
          confirmLabel={t("plans.delete")}
          onCancel={() => {
            setDeleting(null);
          }}
          onConfirm={() => {
            setDeleting(null);
            action.run(
              (ctx) => softDeleteRow(ctx, "plans", deleting.id),
              () => {
                setSelected(null);
                offerUndo(t("plans.deleted", { name: deleting.name }), () => {
                  queue((ctx) => restoreRow(ctx, "plans", deleting.id));
                });
              },
            );
          }}
        />
      )}
      {sheet && (
        <NewRoutineSheet
          startersOnly={sheet === "starters"}
          onClose={() => {
            setSheet(null);
          }}
          onAdded={onAdded}
        />
      )}
    </section>
  );
}
