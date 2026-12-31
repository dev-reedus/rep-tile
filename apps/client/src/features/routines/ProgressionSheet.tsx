import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Popup } from "../../components/Popup.tsx";
import { parseWeightInput, formatWeight } from "../workout/weight.ts";
import { REPS_MIN, REPS_MAX, type ProgressionPatch } from "./actions.ts";
import type { RoutineItem } from "./queries.ts";

export function ProgressionSheet({
  item,
  name,
  save,
  close,
}: {
  item: RoutineItem;
  name: string;
  save: (patch: ProgressionPatch) => void;
  close: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { row } = item;
  const [min, setMin] = useState(String(row.target_reps_min));
  const [max, setMax] = useState(String(row.target_reps_max));
  const [step, setStep] = useState(
    formatWeight(row.progression_step ?? 2.5, "weighted", i18n.language),
  );
  const parsed = parseWeightInput(step, "weighted");
  const amount = parsed.ok ? parsed.value : null;
  const valid =
    amount !== null &&
    Number.isFinite(amount) &&
    amount > 0 &&
    /^\d+$/.test(min) &&
    /^\d+$/.test(max) &&
    Number(min) >= REPS_MIN &&
    Number(max) <= REPS_MAX &&
    Number(max) >= Number(min);
  const field =
    "min-h-11 w-24 max-w-full rounded-xl bg-bg px-2 text-center font-semibold tabular-nums";
  const label = "flex flex-wrap items-center justify-between gap-2";
  return (
    <Popup size="form" label={t("progression.title")} onClose={close}>
      <div className="flex flex-col gap-3 p-4 [overflow-wrap:anywhere]">
        <h2 className="text-xl font-bold">{t("progression.title")}</h2>
        <p className="font-semibold">{name}</p>
        <p className="text-sm text-muted">{t("progression.help")}</p>
        <label className={label}>
          {t("progression.min")}
          <input
            className={field}
            inputMode="numeric"
            value={min}
            onChange={(e) => {
              setMin(e.target.value);
            }}
          />
        </label>
        <label className={label}>
          {t("progression.max")}
          <input
            className={field}
            inputMode="numeric"
            value={max}
            onChange={(e) => {
              setMax(e.target.value);
            }}
          />
        </label>
        <label className={label}>
          {t("progression.step")}
          <input
            className={field}
            inputMode="decimal"
            value={step}
            onChange={(e) => {
              setStep(e.target.value);
            }}
          />
        </label>
        {valid ? (
          <p className="rounded-xl bg-tonal p-3 text-sm text-on-tonal">
            {t("progression.example", {
              sets: row.target_sets,
              min,
              max,
              step,
            })}
          </p>
        ) : (
          <p role="alert" className="text-sm text-danger">
            {t("progression.invalid")}
          </p>
        )}
        <button
          type="button"
          className="action action-primary disabled:opacity-50"
          disabled={!valid}
          onClick={() => {
            if (valid)
              save({
                target_reps_min: Number(min),
                target_reps_max: Number(max),
                progression_step: amount,
              });
          }}
        >
          {t("common.save")}
        </button>
        {row.progression_step != null && (
          <button
            type="button"
            className="action action-tonal"
            onClick={() => {
              save({
                target_reps_min: row.target_reps_min,
                target_reps_max: row.target_reps_min,
                progression_step: null,
              });
            }}
          >
            {t("progression.off")}
          </button>
        )}
        <button type="button" className="action action-tonal" onClick={close}>
          {t("common.cancel")}
        </button>
      </div>
    </Popup>
  );
}
