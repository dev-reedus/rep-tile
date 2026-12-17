import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Switch } from "../../components/Switch.tsx";
import { useDbQuery } from "../../db/react/hooks.ts";
import { useQueuedWrite } from "../../db/react/useQueuedWrite.ts";
import {
  addPlate,
  getPlateLists,
  getPlatesUnit,
  plateText,
  removePlate,
  setPlatesUnit,
  setPlateOn,
  type PlateEntry,
} from "./plates.ts";

type Message = "exists" | "invalid" | null;

/** The gym's plates: their unit, then switch off, add or remove custom ones. */
export function PlateSettings() {
  const { t, i18n } = useTranslation();
  const queue = useQueuedWrite();
  const fieldId = useId();
  const messageId = useId();
  const unitLabelId = useId();
  const [text, setText] = useState("");
  const [message, setMessage] = useState<Message>(null);
  const data = useDbQuery(
    async (ctx) => ({
      unit: await getPlatesUnit(ctx),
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
    <fieldset className="@3xl/page:row-span-3 rounded-2xl bg-surface p-2">
      <legend className="px-3 pt-2 text-sm font-semibold text-muted">
        {t("plates.settings.title")}
      </legend>
      <p className="px-3 pb-1 text-sm text-muted">
        {t("plates.settings.hint")}
      </p>
      <p id={unitLabelId} className="px-3 pt-1 text-sm font-medium">
        {t("plates.settings.unit")}
      </p>
      <div
        role="radiogroup"
        aria-labelledby={unitLabelId}
        className="mx-1 mb-1 flex gap-1 rounded-xl bg-bg/40 p-1"
      >
        {(["kg", "lb"] as const).map((u) => (
          <label
            key={u}
            className="flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-lg text-sm font-medium has-[:checked]:bg-accent has-[:checked]:text-bg has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent"
          >
            <input
              type="radio"
              name="plates-unit"
              className="sr-only"
              checked={unit === u}
              onChange={() => {
                setMessage(null);
                queue((ctx) => setPlatesUnit(ctx, u));
              }}
              // Tapping the unit already shown pins it: it then stays when
              // the app's unit changes.
              onClick={() => {
                if (unit === u) queue((ctx) => setPlatesUnit(ctx, u));
              }}
            />
            {u}
          </label>
        ))}
      </div>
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
