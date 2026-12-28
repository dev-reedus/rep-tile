import { MuscleSchema, type Muscle } from "@reptile/shared";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { MuscleMap } from "../../components/MuscleMap.tsx";
import { muscleAt } from "../../components/muscleMap/shapes.ts";
import { Popup } from "../../components/Popup.tsx";
import { FilterChips } from "./FilterChips.tsx";

/** Adds the muscle at the end, or drops it when already there. */
const toggled = (list: readonly Muscle[], m: Muscle) =>
  list.includes(m) ? list.filter((x) => x !== m) : [...list, m];

/**
 * A large body map in a sheet: tap muscles (or near them) to pick them, tap
 * one again to drop it, then Show exercises applies the choice. The muscle
 * chips stay the keyboard and screen-reader way to filter.
 */
export function BodyPicker(p: {
  selected: readonly Muscle[];
  /** Exercises the list would show with these muscles picked. */
  countFor: (muscles: readonly Muscle[]) => number;
  onApply: (muscles: readonly Muscle[]) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [pending, setPending] = useState(p.selected);
  return (
    <Popup label={t("body.title")} onClose={p.onClose}>
      <div className="flex flex-col gap-2 p-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{t("body.title")}</h2>
          <button
            type="button"
            disabled={pending.length === 0}
            className="min-h-11 shrink-0 rounded-xl px-3 font-medium text-accent disabled:opacity-40"
            onClick={() => {
              setPending([]);
            }}
          >
            {t("body.clear")}
          </button>
        </div>
        <MuscleMap
          primary={pending}
          secondary={[]}
          decorative
          className="mx-auto w-[min(100%,calc(52dvh*1.05))] touch-manipulation"
          onPointer={(view, x, y) => {
            const m = muscleAt(view, x, y);
            if (m !== null) setPending((cur) => toggled(cur, m));
          }}
        />
        <p aria-live="polite" className="min-h-[48px] text-center font-medium">
          {pending.length === 0
            ? t("body.hint")
            : t("body.count", {
                muscle: pending.map((m) => t(`muscles.${m}`)).join(", "),
                count: p.countFor(pending),
              })}
        </p>
        <div className="flex flex-wrap justify-end gap-3">
          <button
            type="button"
            className="min-h-11 rounded-xl px-4"
            onClick={p.onClose}
          >
            {t("common.cancel")}
          </button>
          <button
            type="button"
            data-autofocus
            className="action action-primary"
            onClick={() => {
              p.onApply(pending);
            }}
          >
            {pending.length === 0 ? t("body.showAll") : t("body.show")}
          </button>
        </div>
      </div>
    </Popup>
  );
}

/** The muscle chips with a Body button that opens the map sheet. */
export function MuscleFilter(p: {
  muscles: readonly Muscle[];
  onChange: (muscles: readonly Muscle[]) => void;
  countFor: (muscles: readonly Muscle[]) => number;
}) {
  const { t } = useTranslation();
  const [body, setBody] = useState(false);
  // After picks on the body, bring the first chip into view: the chip row
  // scrolls sideways and the pressed chips may be off-screen.
  const reveal = useRef<string | null>(null);
  const current = p.muscles.join();
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Waits for the picks to arrive (the parent may apply them a tick later).
    if (reveal.current !== current) return;
    reveal.current = null;
    const chip = row.current?.querySelector<HTMLElement>(
      '[aria-pressed="true"]',
    );
    // Not every engine has it (jsdom).
    if (typeof chip?.scrollIntoView === "function")
      chip.scrollIntoView({ inline: "nearest", block: "nearest" });
  });
  return (
    <div ref={row} className="flex items-start gap-2">
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          setBody(true);
        }}
        className="action action-tonal shrink-0 text-sm"
      >
        {t("body.button")}
      </button>
      <div className="min-w-0 flex-1">
        <FilterChips
          label={t("picker.muscle")}
          options={MuscleSchema.options}
          labelOf={(m) => t(`muscles.${m}`)}
          selected={p.muscles}
          onToggle={(m) => {
            p.onChange(toggled(p.muscles, m));
          }}
        />
      </div>
      {body && (
        <BodyPicker
          selected={p.muscles}
          countFor={p.countFor}
          onApply={(muscles) => {
            reveal.current = muscles.join();
            setBody(false);
            p.onChange(muscles);
          }}
          onClose={() => {
            setBody(false);
          }}
        />
      )}
    </div>
  );
}
