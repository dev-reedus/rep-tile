import { MuscleSchema, type Muscle } from "@reptile/shared";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { MuscleMap } from "../../components/MuscleMap.tsx";
import { muscleAt } from "../../components/muscleMap/shapes.ts";
import { Popup } from "../../components/Popup.tsx";
import { FilterChips } from "./FilterChips.tsx";

/**
 * A large body map in a sheet: tap a muscle (or near one) to pick it, tap
 * it again to clear, then Show exercises applies the choice. The muscle
 * chips stay the keyboard and screen-reader way to filter.
 */
export function BodyPicker(p: {
  selected: Muscle | null;
  /** Exercises the list would show with this muscle picked. */
  countFor: (m: Muscle) => number;
  onApply: (m: Muscle | null) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [pending, setPending] = useState<Muscle | null>(p.selected);
  return (
    <Popup label={t("body.title")} onClose={p.onClose}>
      <div className="flex flex-col gap-2 p-2">
        <h2 className="text-lg font-semibold">{t("body.title")}</h2>
        <MuscleMap
          primary={[]}
          secondary={[]}
          selected={pending}
          decorative
          className="mx-auto w-[min(100%,calc(52dvh*1.05))] touch-manipulation"
          onPointer={(view, x, y) => {
            const m = muscleAt(view, x, y);
            if (m !== null) setPending((cur) => (cur === m ? null : m));
          }}
        />
        <p aria-live="polite" className="min-h-6 text-center font-medium">
          {pending === null
            ? t("body.hint")
            : t("body.count", {
                muscle: t(`muscles.${pending}`),
                count: p.countFor(pending),
              })}
        </p>
        <div className="flex justify-end gap-3">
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
            className="min-h-11 rounded-xl bg-accent px-5 font-semibold text-bg"
            onClick={() => {
              p.onApply(pending);
            }}
          >
            {pending === null ? t("body.showAll") : t("body.show")}
          </button>
        </div>
      </div>
    </Popup>
  );
}

/** The muscle chips with a Body button that opens the map sheet. */
export function MuscleFilter(p: {
  muscle: Muscle | null;
  onChange: (m: Muscle | null) => void;
  countFor: (m: Muscle) => number;
}) {
  const { t } = useTranslation();
  const [body, setBody] = useState(false);
  // After a pick on the body, bring its chip into view: the chip row
  // scrolls sideways and the pressed chip may be off-screen.
  const [reveal, setReveal] = useState<{ m: Muscle | null } | null>(null);
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Waits for the pick to arrive (the parent may apply it a tick later).
    if (reveal?.m == null || reveal.m !== p.muscle) return;
    const chip = row.current?.querySelector<HTMLElement>(
      '[aria-pressed="true"]',
    );
    // Not every engine has it (jsdom).
    if (typeof chip?.scrollIntoView === "function")
      chip.scrollIntoView({ inline: "nearest", block: "nearest" });
  }, [reveal, p.muscle]);
  return (
    <div ref={row} className="flex items-start gap-2">
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          setBody(true);
        }}
        className="min-h-11 shrink-0 rounded-full border border-accent px-4 text-sm text-accent"
      >
        {t("body.button")}
      </button>
      <div className="min-w-0 flex-1">
        <FilterChips
          label={t("picker.muscle")}
          options={MuscleSchema.options}
          labelOf={(m) => t(`muscles.${m}`)}
          selected={p.muscle === null ? [] : [p.muscle]}
          onToggle={(m) => {
            p.onChange(p.muscle === m ? null : m);
          }}
        />
      </div>
      {body && (
        <BodyPicker
          selected={p.muscle}
          countFor={p.countFor}
          onApply={(m) => {
            setBody(false);
            p.onChange(m);
            setReveal({ m });
          }}
          onClose={() => {
            setBody(false);
          }}
        />
      )}
    </div>
  );
}
