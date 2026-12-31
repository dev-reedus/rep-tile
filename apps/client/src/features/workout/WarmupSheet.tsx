import {
  barIn,
  hasWarmup,
  warmupRamp,
  type WeightUnit,
  type WarmupLoad,
} from "@reptile/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Popup } from "../../components/Popup.tsx";
import { useDbQuery } from "../../db/react/hooks.ts";
import {
  exerciseBar,
  getPlateLists,
  getPlatesUnit,
  stockFor,
  plateText,
} from "../plates/plates.ts";
import { cardUnit, type LoggedExercise } from "./useWorkoutDetail.ts";
import {
  formatWeight,
  parseRepsInput,
  parseWeightInput,
  weightStep,
} from "./weight.ts";

const input =
  "min-h-11 rounded-xl bg-bg px-3 text-center font-semibold tabular-nums";
export function WarmupSheet({
  item,
  close,
  add,
}: {
  item: LoggedExercise;
  close: () => void;
  add: (unit: WeightUnit, loads: WarmupLoad[]) => void;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const working = item.sets.filter(
    (s) => s.set_type === "working" && (s.weight_value ?? 0) > 0,
  );
  const base = working.find((s) => !s.completed_at) ?? working[0];
  const unit = base?.weight_unit ?? cardUnit(item);
  const [override, setText] = useState<string | null>(null);
  const text =
    override ?? formatWeight(base?.weight_value ?? null, "weighted", locale);
  const [reps, setReps] = useState<Record<number, string>>({});
  const [excluded, setExcluded] = useState<number[]>([]);
  const { data: equipment } = useDbQuery(
    async (ctx) => {
      if (item.exercise.equipment !== "barbell") return null;
      const gym = await getPlatesUnit(ctx);
      return {
        unit: gym,
        bar: barIn(exerciseBar(item.exercise), gym),
        plates: stockFor(await getPlateLists(ctx), gym),
      };
    },
    [
      item.exercise.id,
      item.exercise.bar_weight_value,
      item.exercise.bar_weight_unit,
    ],
  );
  const parsed = parseWeightInput(text, "weighted");
  const target = parsed.ok ? parsed.value : null;
  const valid = target !== null && target > 0 && target <= 5000;
  const options =
    valid && equipment !== undefined
      ? warmupRamp(target, unit, weightStep(unit), equipment)
      : [];
  const rows = options.map(({ weight, percent, reps: defaultReps }) => {
    const present = hasWarmup(item.sets, weight, unit);
    const checked = !present && !excluded.includes(percent);
    const count = reps[percent] ?? String(defaultReps);
    return { weight, percent, present, checked, count };
  });
  const selected: WarmupLoad[] = [];
  let invalid = false;
  for (const row of rows) {
    if (!row.checked) continue;
    const value = parseRepsInput(row.count);
    if (value.ok && value.value)
      selected.push({ weight: row.weight, reps: value.value });
    else invalid = true;
  }
  const title = t("warmups.title");
  return (
    <Popup size="form" label={title} onClose={close}>
      <div className="flex flex-col gap-3 p-4 [overflow-wrap:anywhere]">
        <h2 className="text-xl font-bold">{title}</h2>
        <label className="flex flex-wrap items-center justify-between gap-2 font-semibold">
          {t("warmups.weight", { unit })}
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            className={input + " w-28 max-w-full"}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
            }}
          />
        </label>
        <p className="text-sm text-muted">{t("warmups.hint")}</p>
        {equipment && (
          <p className="text-sm text-muted">
            {t("warmups.bar", {
              bar: plateText(equipment.bar, equipment.unit, locale),
            })}
          </p>
        )}
        {!valid ? (
          <p role="status">{t("warmups.enter")}</p>
        ) : equipment === undefined ? (
          <p>{t("common.loading")}</p>
        ) : options.length === 0 ? (
          <p role="status">{t("warmups.light")}</p>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              {rows.map(({ weight, percent, present, checked, count }) => {
                const load = plateText(weight, unit, locale);
                return (
                  <div
                    key={percent}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-2"
                  >
                    <label className="flex min-h-11 cursor-pointer items-center gap-2">
                      <input
                        className="size-5 accent-accent"
                        type="checkbox"
                        checked={checked}
                        disabled={present}
                        onChange={() => {
                          setExcluded((prev) =>
                            checked
                              ? [...prev, percent]
                              : prev.filter((p) => p !== percent),
                          );
                        }}
                      />
                      <span>
                        <span className="block text-xs text-muted">
                          {percent}%
                        </span>
                        <strong>{load}</strong>
                      </span>
                    </label>
                    {present ? (
                      <span className="text-sm text-muted">
                        {t("warmups.present")}
                      </span>
                    ) : (
                      <label className="flex flex-wrap items-center gap-1 text-sm">
                        {t("log.reps")}
                        <input
                          type="text"
                          inputMode="numeric"
                          className={input + " w-16"}
                          aria-label={t("warmups.reps", { load })}
                          value={count}
                          disabled={!checked}
                          maxLength={3}
                          onChange={(e) => {
                            setReps({ ...reps, [percent]: e.target.value });
                          }}
                        />
                      </label>
                    )}
                  </div>
                );
              })}
            </div>
            {invalid && (
              <p role="alert" className="text-danger">
                {t("warmups.invalid")}
              </p>
            )}
          </>
        )}
        <button
          type="button"
          className="action action-primary disabled:opacity-50"
          disabled={invalid || !selected.length}
          onClick={() => {
            add(unit, selected);
          }}
        >
          {t("warmups.add")}
        </button>
        <button type="button" className="action action-tonal" onClick={close}>
          {t("common.cancel")}
        </button>
      </div>
    </Popup>
  );
}
