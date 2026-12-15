import type { Routine } from "@reptile/shared";
import { useNavigate } from "@tanstack/react-router";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Popup } from "../../components/Popup.tsx";
import { useDbAction } from "../../db/react/hooks.ts";
import { createFromStarter, createRoutine } from "./actions.ts";
import { STARTERS, type StarterId } from "./starters.ts";

const PLANS: readonly { id: StarterId; nameKey: string }[] = [
  { id: "fullBody", nameKey: "routines.starters.fullBody" },
  { id: "upperLower", nameKey: "routines.starters.upperLower" },
  { id: "pushPullLegs", nameKey: "routines.starters.pushPullLegs" },
];

const option =
  "flex min-h-14 w-full flex-col items-start justify-center rounded-xl border border-border px-4 py-2 text-left";

/** "New routine": a blank one (asks for a name) or one of the ready-made plans. */
export function NewRoutineSheet({
  onClose,
  onAdded,
}: {
  onClose: () => void;
  onAdded: (routines: Routine[]) => void;
}) {
  const { t } = useTranslation();
  const action = useDbAction();
  const navigate = useNavigate();
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState(() => t("routines.defaultName"));
  const inputId = useId();

  const createBlank = () => {
    if (name.trim() === "") return;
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
    <Popup label={t("routines.sheet.title")} onClose={onClose}>
      <div className="flex flex-col gap-2 p-2">
        <h2 className="font-semibold">{t("routines.sheet.title")}</h2>
        {naming ? (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              createBlank();
            }}
          >
            <label htmlFor={inputId} className="text-sm text-muted">
              {t("routines.renameLabel")}
            </label>
            <input
              id={inputId}
              value={name}
              maxLength={60}
              onChange={(e) => {
                setName(e.target.value);
              }}
              className="min-h-11 rounded-xl border border-border bg-bg px-3"
            />
            <div className="flex gap-2">
              <button
                type="button"
                className="min-h-11 flex-1 rounded-xl px-4"
                onClick={onClose}
              >
                {t("common.cancel")}
              </button>
              <button
                type="submit"
                disabled={name.trim() === "" || action.pending}
                className="min-h-11 flex-1 rounded-xl bg-accent font-semibold text-bg disabled:opacity-50"
              >
                {t("common.save")}
              </button>
            </div>
          </form>
        ) : (
          <>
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
            {PLANS.map((plan) => (
              <button
                key={plan.id}
                type="button"
                className={option}
                disabled={action.pending}
                onClick={() => {
                  action.run(
                    (ctx) => createFromStarter(ctx, plan.id, (k) => t(k)),
                    (made) => {
                      onClose();
                      onAdded(made);
                    },
                  );
                }}
              >
                <span className="font-medium">{t(plan.nameKey)}</span>
                <span className="text-sm text-muted">
                  {t("routines.starters.hint", {
                    count: STARTERS[plan.id].length,
                  })}
                </span>
              </button>
            ))}
          </>
        )}
      </div>
    </Popup>
  );
}
