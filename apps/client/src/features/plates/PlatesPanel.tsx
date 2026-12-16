import {
  barIn,
  calculatePlates,
  loadableAround,
  plateSetIndex,
  QUICK_BARS,
  type WeightUnit,
} from "@reptile/shared";
import { Link } from "@tanstack/react-router";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Popup } from "../../components/Popup.tsx";
import { useDbQuery } from "../../db/react/hooks.ts";
import { updateSet } from "../workout/actions.ts";
import type { Queue } from "../workout/SetRow.tsx";
import { setLabels } from "../workout/setLabels.ts";
import type { LoggedExercise } from "../workout/useWorkoutDetail.ts";
import {
  exerciseBar,
  getPlateLists,
  plateText,
  setExerciseBar,
  stockFor,
} from "./plates.ts";

const milli = (x: number) => Math.round(x * 1000);
/** Tallest plate drawn at full height; lighter ones scale down. */
const TALLEST: Record<WeightUnit, number> = { kg: 25, lb: 45 };

/** The bar with its plates, both sides. Decorative: the text says it all. */
function BarDrawing({
  perSide,
  unit,
}: {
  perSide: readonly number[];
  unit: WeightUnit;
}) {
  const plate = (w: number, i: number) => (
    <span
      key={i}
      className="w-2.5 min-w-1 shrink rounded-sm bg-accent"
      style={{ height: `${String(30 + 70 * Math.min(w / TALLEST[unit], 1))}%` }}
    />
  );
  return (
    <div aria-hidden="true" className="flex h-20 items-center justify-center">
      <span className="h-2 w-6 shrink-0 rounded-l bg-muted" />
      <span className="flex h-full min-w-0 flex-row-reverse items-center gap-0.5">
        {perSide.map(plate)}
      </span>
      <span className="h-2 w-20 shrink rounded bg-muted" />
      <span className="flex h-full min-w-0 items-center gap-0.5">
        {perSide.map(plate)}
      </span>
      <span className="h-2 w-6 shrink-0 rounded-r bg-muted" />
    </div>
  );
}

function MoveButton({
  kind,
  label,
  text,
  onPress,
}: {
  kind: "up" | "down";
  label: string;
  text: string;
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      className="min-h-11 flex-1 rounded-xl bg-surface px-3 font-semibold"
      onClick={(e) => {
        // ↑/↓ disappear once the weight loads: keep focus in the panel so
        // Escape and Tab still work (Safari doesn't focus a tapped button).
        e.currentTarget.closest<HTMLElement>("[data-plates-content]")?.focus();
        onPress();
      }}
    >
      <span aria-hidden="true">{kind === "up" ? "↑" : "↓"} </span>
      {text}
    </button>
  );
}

/**
 * Plates per side for the set to load next (the first unticked, else the
 * last), with ↑/↓ to the nearest loadable weights and the exercise's bar.
 * Everything is derived from the live `item`, so edits show at once.
 */
export function PlatesPanel({
  item,
  queue,
  onClose,
}: {
  item: LoggedExercise;
  queue: Queue;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const lists = useDbQuery((ctx) => getPlateLists(ctx), []).data;
  const otherId = useId();
  const [other, setOther] = useState("");
  const index = plateSetIndex(item.sets);
  const set = item.sets[index];
  if (set === undefined || lists === undefined) return null;

  const unit = set.weight_unit;
  const label = setLabels(item.sets)[index] ?? "";
  const bar = barIn(exerciseBar(item.exercise), unit);
  const stock = stockFor(lists, unit);
  const text = (w: number) => plateText(w, unit, locale);
  const target = set.weight_value;

  const moveTo = (weight: number) => {
    queue((ctx) => updateSet(ctx, set.id, { weight_value: weight }));
  };
  const chooseBar = (value: number) => {
    queue((ctx) => setExerciseBar(ctx, item.exercise.id, { value, unit }));
  };
  const commitOther = () => {
    const value = Number(other.trim().replace(",", "."));
    if (other.trim() === "" || !(value > 0 && value < 100)) return;
    chooseBar(value);
    setOther("");
  };

  const moveButton = (kind: "up" | "down", weight: number) => (
    <MoveButton
      kind={kind}
      label={t(`plates.panel.${kind}`, { weight: text(weight) })}
      text={text(weight)}
      onPress={() => {
        moveTo(weight);
      }}
    />
  );

  let body;
  if (target === null) {
    body = <p>{t("plates.panel.noWeight")}</p>;
  } else if (milli(target) < milli(bar)) {
    body = (
      <>
        <p>{t("plates.panel.belowBar")}</p>
        <div className="flex gap-2">{moveButton("up", bar)}</div>
      </>
    );
  } else if (milli(target) === milli(bar)) {
    body = (
      <>
        <BarDrawing perSide={[]} unit={unit} />
        <p>{t("plates.panel.justBar")}</p>
      </>
    );
  } else if (stock.length === 0) {
    body = (
      <p className="flex flex-wrap items-center gap-x-2">
        {t("plates.panel.noPlates")}
        <Link
          to="/settings"
          search={{ workout: undefined }}
          className="inline-flex min-h-11 items-center text-accent underline"
        >
          {t("nav.settings")}
        </Link>
      </p>
    );
  } else {
    const result = calculatePlates({ target, bar, plates: stock });
    if (result.exact) {
      body = (
        <>
          <BarDrawing perSide={result.perSide} unit={unit} />
          <p className="text-lg font-semibold tabular-nums">
            {t("plates.panel.perSide", {
              plates: result.perSide
                .map((w) => new Intl.NumberFormat(locale).format(w))
                .join(" · "),
            })}
          </p>
        </>
      );
    } else {
      const around = loadableAround({ target, bar, plates: stock });
      body = (
        <>
          <p>{t("plates.panel.notExact", { weight: text(target) })}</p>
          <div className="flex flex-wrap gap-2">
            {around.above !== null && moveButton("up", around.above)}
            {around.below !== null && moveButton("down", around.below)}
          </div>
        </>
      );
    }
  }

  return (
    <Popup label={t("plates.panel.title")} onClose={onClose}>
      <div
        data-plates-content=""
        tabIndex={-1}
        className="flex flex-col gap-3 p-3 focus:outline-none"
      >
        <p className="font-semibold">
          {t("plates.panel.set", {
            label,
            weight: target === null ? "—" : text(target),
          })}
        </p>
        <div aria-live="polite" className="flex flex-col gap-2">
          {body}
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="pb-1 text-sm font-semibold text-muted">
            {t("plates.panel.bar")}
          </legend>
          <div className="flex flex-wrap gap-1 rounded-xl bg-surface p-1">
            {QUICK_BARS[unit].map((q) => (
              <label
                key={q}
                className="flex min-h-11 min-w-11 flex-1 cursor-pointer items-center justify-center rounded-lg px-3 text-sm font-medium has-[:checked]:bg-accent has-[:checked]:text-bg has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent"
              >
                <input
                  type="radio"
                  name={`bar-${item.exercise.id}`}
                  className="sr-only"
                  checked={milli(q) === milli(bar)}
                  onChange={() => {
                    chooseBar(q);
                  }}
                />
                {text(q)}
              </label>
            ))}
          </div>
          <label htmlFor={otherId} className="text-sm text-muted">
            {t("plates.panel.otherBar")}
          </label>
          <input
            id={otherId}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={other}
            placeholder={
              QUICK_BARS[unit].some((q) => milli(q) === milli(bar))
                ? ""
                : text(bar)
            }
            onChange={(e) => {
              setOther(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commitOther();
              }
            }}
            onBlur={commitOther}
            className="min-h-11 w-full min-w-0 rounded-lg border border-border bg-bg px-3"
          />
        </fieldset>
      </div>
    </Popup>
  );
}
