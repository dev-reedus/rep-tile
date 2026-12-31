import {
  barIn,
  plateLoad,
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
  getPlatesUnit,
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
    <div
      aria-hidden="true"
      data-bar-drawing=""
      className="mx-auto flex h-20 w-[96%] items-center justify-center"
    >
      <span className="h-2 w-[8%] shrink-0 rounded-l bg-muted" />
      <span className="flex h-full max-w-[31%] min-w-0 flex-row-reverse items-center gap-0.5">
        {perSide.map(plate)}
      </span>
      <span className="h-2 min-w-[22%] flex-1 bg-muted" />
      <span className="flex h-full max-w-[31%] min-w-0 items-center gap-0.5">
        {perSide.map(plate)}
      </span>
      <span className="h-2 w-[8%] shrink-0 rounded-r bg-muted" />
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
  const plates = useDbQuery(
    async (ctx) => ({
      lists: await getPlateLists(ctx),
      unit: await getPlatesUnit(ctx),
    }),
    [],
  ).data;
  const otherId = useId();
  const [other, setOther] = useState("");
  const [badBar, setBadBar] = useState(false);
  const badBarId = useId();
  const index = plateSetIndex(item.sets);
  const set = item.sets[index];
  if (set === undefined || plates === undefined) return null;

  // The set keeps its own unit; plates, bar and the drawing use the gym's.
  const unit = set.weight_unit;
  const platesUnit = plates.unit;
  const same = unit === platesUnit;
  const label = setLabels(item.sets)[index] ?? "";
  const bar = barIn(exerciseBar(item.exercise), platesUnit);
  const stock = stockFor(plates.lists, platesUnit);
  const text = (w: number) => plateText(w, unit, locale);
  const plateWeight = (w: number) => plateText(w, platesUnit, locale);
  const target = set.weight_value;

  const moveTo = (weight: number) => {
    queue((ctx) => updateSet(ctx, set.id, { weight_value: weight }));
  };
  const chooseBar = (value: number) => {
    queue((ctx) =>
      setExerciseBar(ctx, item.exercise.id, { value, unit: platesUnit }),
    );
  };
  /** Saves a typed bar; a bad one is flagged, or dropped when closing. */
  const commitOther = (closing: boolean) => {
    const value = Number(other.trim().replace(",", "."));
    if (other.trim() === "") return;
    if (!(value > 0 && value < 100)) {
      if (!closing) setBadBar(true);
      return;
    }
    // Blur and close can both fire: the same bar again is not a new write.
    if (milli(value) !== milli(bar)) chooseBar(value);
    setOther("");
    setBadBar(false);
  };
  const close = () => {
    commitOther(true);
    onClose();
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

  const load =
    target === null
      ? null
      : plateLoad({
          weight: target,
          weightUnit: unit,
          platesUnit,
          bar,
          plates: stock,
        });
  const onBar = (total: number) =>
    same ? null : (
      <p className="text-sm text-muted">
        {t("plates.panel.onBar", { weight: plateWeight(total) })}
      </p>
    );

  let body;
  if (load === null || target === null) {
    body = <p>{t("plates.panel.noWeight")}</p>;
  } else if (load.loaded !== null && load.loaded.perSide.length === 0) {
    body = (
      <>
        <BarDrawing perSide={[]} unit={platesUnit} />
        <p>{t("plates.panel.justBar")}</p>
        {onBar(load.loaded.total)}
      </>
    );
  } else if (load.loaded !== null) {
    body = (
      <>
        <BarDrawing perSide={load.loaded.perSide} unit={platesUnit} />
        <p className="text-lg font-semibold tabular-nums">
          {t("plates.panel.perSide", {
            plates:
              load.loaded.perSide
                .map((w) => new Intl.NumberFormat(locale).format(w))
                .join(" · ") + ` ${platesUnit}`,
          })}
        </p>
        {onBar(load.loaded.total)}
      </>
    );
  } else if (milli(load.target) < milli(bar)) {
    body = (
      <>
        <p>{t("plates.panel.belowBar")}</p>
        <div className="flex gap-2">
          {load.up !== null && moveButton("up", load.up)}
        </div>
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
    body = (
      <>
        <p>{t("plates.panel.notExact", { weight: text(target) })}</p>
        <div className="flex flex-wrap gap-2">
          {load.up !== null && moveButton("up", load.up)}
          {load.down !== null && moveButton("down", load.down)}
        </div>
      </>
    );
  }

  return (
    <Popup size="form" label={t("plates.panel.title")} onClose={close}>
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
          {load !== null && load.loaded === null && !same && (
            <span className="font-normal text-muted">
              {" "}
              {t("plates.panel.converted", {
                weight: `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(load.target)} ${platesUnit}`,
              })}
            </span>
          )}
        </p>
        <div aria-live="polite" className="flex flex-col gap-2">
          {body}
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="pb-1 text-sm font-semibold text-muted">
            {t("plates.panel.bar")}
          </legend>
          <div className="flex flex-wrap gap-1 rounded-xl bg-surface p-1">
            {QUICK_BARS[platesUnit].map((q) => (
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
                {plateWeight(q)}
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
              QUICK_BARS[platesUnit].some((q) => milli(q) === milli(bar))
                ? ""
                : plateWeight(bar)
            }
            onChange={(e) => {
              setOther(e.target.value);
              setBadBar(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commitOther(false);
              }
            }}
            onBlur={() => {
              commitOther(false);
            }}
            aria-invalid={badBar}
            aria-describedby={badBarId}
            className="min-h-11 w-full min-w-0 rounded-lg border border-border bg-bg px-3"
          />
          <p
            id={badBarId}
            aria-live="polite"
            className="text-sm text-danger empty:hidden"
          >
            {badBar ? t("plates.panel.badBar") : ""}
          </p>
        </fieldset>
      </div>
    </Popup>
  );
}
