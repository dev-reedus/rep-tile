import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Popup } from "../../components/Popup.tsx";
import { useDbAction } from "../../db/react/hooks.ts";
import { createRoutine } from "./actions.ts";
import { NameForm } from "./NameForm.tsx";
import { STARTERS, STARTER_IDS } from "./starters.ts";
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
    <Popup label={title} onClose={onClose}>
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
  return (
    <>
      {STARTER_IDS.map((id) => (
        <button
          key={id}
          type="button"
          className={
            inline
              ? "relative flex min-h-20 flex-col items-start justify-center rounded-2xl border border-border bg-surface py-3 pl-5 pr-14 text-left hover:border-accent/60"
              : option
          }
          aria-label={
            inline
              ? t("routines.addPlan", { name: t(`routines.starters.${id}`) })
              : undefined
          }
          disabled={action.pending}
          onClick={() => {
            action.run((ctx) => addStarterPlan(ctx, id, (k) => t(k)), onAdded);
          }}
        >
          <span className="font-medium">{t(`routines.starters.${id}`)}</span>
          {inline && (
            <span
              aria-hidden="true"
              className="absolute right-4 grid size-8 place-items-center rounded-full bg-accent/10 text-xl text-accent"
            >
              +
            </span>
          )}
          <span className="text-sm text-muted">
            {t("routines.starters.hint", {
              count: STARTERS[id].length,
            })}
          </span>
        </button>
      ))}
    </>
  );
}
