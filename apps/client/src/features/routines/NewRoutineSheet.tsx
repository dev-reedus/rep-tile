import { CATALOG_BY_SLUG } from "@reptile/exercise-data";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { MuscleMap } from "../../components/MuscleMap.tsx";
import { Popup } from "../../components/Popup.tsx";
import { useDbAction } from "../../db/react/hooks.ts";
import { createRoutine } from "./actions.ts";
import { NameForm } from "./NameForm.tsx";
import { STARTERS, STARTER_IDS, STARTER_INFO } from "./starters.ts";
import { addStarterPlan, type AddedPlan } from "./plans.ts";

const option =
  "flex min-h-14 w-full flex-col items-start justify-center rounded-xl border border-border px-4 py-2 text-left";

/** "New routine": a blank one (asks for a name) or one of the ready-made plans. */
export function NewRoutineSheet({
  startersOnly,
  onClose,
  onAdded,
}: {
  startersOnly: boolean;
  onClose: () => void;
  onAdded: (routines: AddedPlan) => void;
}) {
  const { t } = useTranslation();
  const action = useDbAction();
  const navigate = useNavigate();
  const [naming, setNaming] = useState(false);

  const title = t(startersOnly ? "plans.browse" : "routines.sheet.title");
  const createBlank = (name: string) => {
    action.run(
      (ctx) => createRoutine(ctx, name),
      (routine) => {
        onClose();
        void navigate({
          to: "/workout/routines/$routineId",
          params: { routineId: routine.id },
        });
      },
    );
  };

  return (
    <Popup size="form" label={title} onClose={onClose}>
      <div className="flex flex-col gap-2 p-2">
        <h2 className="font-semibold">{title}</h2>
        {naming ? (
          <NameForm
            initial={t("routines.defaultName")}
            busy={action.pending}
            onCancel={onClose}
            onSave={createBlank}
          />
        ) : (
          <>
            {!startersOnly && (
              <button
                type="button"
                className={option}
                onClick={() => {
                  setNaming(true);
                }}
              >
                <span className="font-medium">{t("routines.sheet.blank")}</span>
                <span className="text-sm text-muted">
                  {t("routines.sheet.blankHint")}
                </span>
              </button>
            )}
            <StarterPlans
              onAdded={(made) => {
                onClose();
                onAdded(made);
              }}
            />
          </>
        )}
      </div>
    </Popup>
  );
}

export function StarterPlans({
  onAdded,
  inline = false,
}: {
  inline?: boolean;
  onAdded: (made: AddedPlan) => void;
}) {
  const { t } = useTranslation();
  const action = useDbAction();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  return (
    <>
      {STARTER_IDS.map((id) => {
        const { weekly, level, goal } = STARTER_INFO[id];
        const sessions = STARTERS[id];
        const gear = new Set(
          sessions.flatMap((session) =>
            session.items.flatMap(
              (item) => CATALOG_BY_SLUG.get(item.slug)?.equipment ?? [],
            ),
          ),
        );
        return (
          <div
            key={id}
            className="flex flex-col rounded-2xl border border-border bg-surface"
          >
            <button
              type="button"
              className={
                inline
                  ? "relative flex min-h-20 flex-col items-start justify-center rounded-2xl py-3 pl-5 pr-14 text-left hover:border-accent/60"
                  : "flex flex-col items-start px-4 py-3 text-left"
              }
              aria-label={
                inline
                  ? t("routines.addPlan", {
                      name: t(`routines.starters.${id}`),
                    })
                  : undefined
              }
              disabled={action.pending}
              onClick={() => {
                action.run(
                  (ctx) => addStarterPlan(ctx, id, (k) => t(k)),
                  onAdded,
                );
              }}
            >
              <span className="font-medium">
                {t(`routines.starters.${id}`)}
              </span>
              {inline && (
                <span
                  aria-hidden="true"
                  className="absolute right-4 grid size-8 place-items-center rounded-full bg-accent/10 text-xl text-accent"
                >
                  +
                </span>
              )}
              <span className="text-sm text-muted">
                {t("routines.starters.hint", { count: sessions.length })} ·{" "}
                {t("routines.starters.minimum", { weekly })}
              </span>
              <span className="text-sm text-muted">
                {t("routines.starters." + level)} ·{" "}
                {t("routines.starters." + goal)}
              </span>
            </button>
            <details
              onToggle={(event) => {
                const open = event.currentTarget.open;
                setExpanded((previous) => ({ ...previous, [id]: open }));
              }}
              className="border-t border-border px-4 text-sm"
            >
              <summary className="min-h-11 cursor-pointer py-3 font-medium text-accent">
                {t("routines.starters.preview")}
              </summary>
              <p className="mb-3 text-muted">
                {[
                  ...Array.from(gear, (g) => t("equipment." + g)),
                  ...(id === "dumbbell" ? [t("routines.starters.bench")] : []),
                ].join(" · ")}
              </p>
              <ol className="list-decimal space-y-3 pb-3 pl-5">
                {sessions.map((session) => {
                  const exercises = session.items.map((item) =>
                    CATALOG_BY_SLUG.get(item.slug),
                  );
                  const muscles = [
                    ...new Set(exercises.flatMap((e) => e?.primary ?? [])),
                  ];
                  const secondary = [
                    ...new Set(exercises.flatMap((e) => e?.secondary ?? [])),
                  ];
                  return (
                    <li key={session.nameKey}>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="min-w-0 flex-1 basis-32 wrap-anywhere">
                          <strong>{t(session.nameKey)}</strong>
                          <p className="text-muted">
                            {t("routines.starters.primary", {
                              muscles: Array.from(muscles, (m) =>
                                t("muscles." + m),
                              ).join(", "),
                            })}
                          </p>
                        </div>
                        {expanded[id] && (
                          <MuscleMap
                            primary={muscles}
                            secondary={secondary}
                            unlabelled
                            className="w-20 shrink-0"
                          />
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
              {weekly > sessions.length && (
                <p className="pb-3 text-muted">
                  {t("routines.starters.repeat")}
                </p>
              )}
            </details>
          </div>
        );
      })}
    </>
  );
}
