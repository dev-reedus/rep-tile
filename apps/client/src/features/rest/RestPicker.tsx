import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Popup } from "../../components/Popup.tsx";
import { formatRest, MAX_REST_SEC } from "./restTimer.ts";

const PRESETS = [0, 30, 60, 90, 120, 150, 180, 240, 300] as const;

/** Picks an exercise's default rest: ±15 s or a common length; 0 = Off. */
export function RestPicker({
  exerciseName,
  value,
  onSave,
  onClose,
}: {
  exerciseName: string;
  value: number;
  onSave: (sec: number) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(value);
  const label = (sec: number) => (sec === 0 ? t("rest.off") : formatRest(sec));
  const step = (delta: number) => {
    setDraft((d) => Math.min(MAX_REST_SEC, Math.max(0, d + delta)));
  };
  const stepClass =
    "min-h-11 min-w-11 rounded-xl border border-border px-3 font-medium tabular-nums";

  return (
    <Popup
      label={t("rest.picker.title", { exercise: exerciseName })}
      onClose={onClose}
    >
      <div className="flex flex-col gap-3 p-2">
        <h2 className="font-semibold">
          {t("rest.picker.title", { exercise: exerciseName })}
        </h2>
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            aria-label={t("rest.minus")}
            className={stepClass}
            onClick={() => {
              step(-15);
            }}
          >
            −15
          </button>
          <output
            role="status"
            className="min-w-20 text-center text-2xl font-semibold tabular-nums"
          >
            {label(draft)}
          </output>
          <button
            type="button"
            aria-label={t("rest.plus")}
            className={stepClass}
            onClick={() => {
              step(15);
            }}
          >
            +15
          </button>
        </div>
        <div
          role="radiogroup"
          aria-label={t("rest.picker.title", { exercise: exerciseName })}
          className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-2"
        >
          {PRESETS.map((sec) => (
            <button
              key={sec}
              type="button"
              role="radio"
              aria-checked={draft === sec}
              onClick={() => {
                setDraft(sec);
              }}
              className={`min-h-11 rounded-xl border tabular-nums ${
                draft === sec
                  ? "border-accent bg-accent text-bg"
                  : "border-border"
              }`}
            >
              {label(sec)}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            className="min-h-11 flex-1 rounded-xl px-4"
            onClick={onClose}
          >
            {t("common.cancel")}
          </button>
          <button
            type="button"
            className="min-h-11 flex-1 rounded-xl bg-accent font-semibold text-bg"
            onClick={() => {
              onClose();
              onSave(draft);
            }}
          >
            {t("rest.picker.save")}
          </button>
        </div>
      </div>
    </Popup>
  );
}
