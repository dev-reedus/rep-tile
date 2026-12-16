import type { WeightUnit } from "@reptile/shared";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Switch } from "../../components/Switch.tsx";
import { useDbQuery } from "../../db/react/hooks.ts";
import { useQueuedWrite } from "../../db/react/useQueuedWrite.ts";
import { weightUnit } from "../history/useWorkoutSummary.ts";
import {
  addPlate,
  getPlateLists,
  removePlate,
  setPlateOn,
  type PlateEntry,
} from "./plates.ts";

type Message = "exists" | "invalid" | null;

/** "2.5 kg", in the locale's number format. */
export function plateText(weight: number, unit: WeightUnit, locale: string) {
  const n = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  return `${n.format(weight)} ${unit}`;
}

/** The plates of the current weight unit: switch off, add or remove custom ones. */
export function PlateSettings() {
  const { t, i18n } = useTranslation();
  const queue = useQueuedWrite();
  const fieldId = useId();
  const messageId = useId();
  const [text, setText] = useState("");
  const [message, setMessage] = useState<Message>(null);
  const data = useDbQuery(
    async (ctx) => ({
      unit: await weightUnit(ctx),
      lists: await getPlateLists(ctx),
    }),
    [],
  ).data;
  if (data === undefined) return null;
  const { unit } = data;
  const list: PlateEntry[] = data.lists[unit];
  const label = (w: number) => plateText(w, unit, i18n.language);

  const add = () => {
    const weight = Number(text.trim().replace(",", "."));
    queue(async (ctx) => {
      const result = await addPlate(
        ctx,
        unit,
        text.trim() === "" ? NaN : weight,
      );
      if (result === "added") {
        setText("");
        setMessage(null);
      } else {
        setMessage(result);
      }
    });
  };

  return (
    <fieldset className="rounded-2xl bg-surface p-2">
      <legend className="px-3 pt-2 text-sm font-semibold text-muted">
        {t("plates.settings.title")}
      </legend>
      <p className="px-3 pb-1 text-sm text-muted">
        {t("plates.settings.hint")}
      </p>
      {list.map((p) => (
        <div key={p.weight} className="flex items-center gap-1">
          <div className="min-w-0 flex-1">
            <Switch
              label={label(p.weight)}
              checked={p.on}
              onChange={() => {
                // Read the saved state when the tap is applied, so quick
                // repeated taps on one plate alternate correctly.
                queue(async (ctx) => {
                  const saved = (await getPlateLists(ctx))[unit].find(
                    (x) => x.weight === p.weight,
                  );
                  if (saved !== undefined)
                    await setPlateOn(ctx, unit, p.weight, !saved.on);
                });
              }}
            />
          </div>
          {p.custom && (
            <button
              type="button"
              aria-label={t("plates.settings.remove", {
                plate: label(p.weight),
              })}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted"
              onClick={() => {
                queue((ctx) => removePlate(ctx, unit, p.weight));
              }}
            >
              <span aria-hidden="true">✕</span>
            </button>
          )}
        </div>
      ))}
      <form
        className="flex flex-wrap items-end gap-2 px-3 pt-2 pb-1"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <label htmlFor={fieldId} className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-sm text-muted">
            {t("plates.settings.addLabel", { unit })}
          </span>
          <input
            id={fieldId}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={text}
            aria-describedby={messageId}
            aria-invalid={message !== null}
            onChange={(e) => {
              setText(e.target.value);
              setMessage(null);
            }}
            className="min-h-11 w-full min-w-0 rounded-lg border border-border bg-bg px-3"
          />
        </label>
        <button
          type="submit"
          className="min-h-11 rounded-lg bg-accent px-4 font-semibold text-bg"
        >
          {t("plates.settings.add")}
        </button>
        <p
          id={messageId}
          aria-live="polite"
          className="basis-full text-sm text-danger empty:hidden"
        >
          {message === null ? "" : t(`plates.settings.${message}`)}
        </p>
      </form>
    </fieldset>
  );
}
