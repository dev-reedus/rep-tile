import {
  SetTypeSchema,
  type ExerciseKind,
  type SetType,
  type GroupRound,
  type WorkoutSet,
} from "@reptile/shared";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Menu } from "../../components/Popup.tsx";
import type { DbContext } from "../../db/context.ts";
import {
  canComplete,
  clearsMeasurement,
  setDone,
  updateSet,
  type SetPatch,
} from "./actions.ts";
import { RirPicker } from "./RirPicker.tsx";
import { Stepper } from "./Stepper.tsx";
import {
  formatWeight,
  parseRepsInput,
  parseWeightInput,
  stepWeight,
} from "./weight.ts";

export type Queue = (fn: (ctx: DbContext) => Promise<unknown>) => void;

type Draft = SetPatch & { done?: boolean };

type Shown = Pick<
  WorkoutSet,
  | "set_type"
  | "weight_value"
  | "weight_unit"
  | "reps"
  | "rir"
  | "duration_sec"
  | "distance_m"
> & {
  done: boolean;
};

const shownOf = (set: WorkoutSet, draft: Draft): Shown => ({
  set_type: draft.set_type ?? set.set_type,
  weight_value:
    "weight_value" in draft ? (draft.weight_value ?? null) : set.weight_value,
  weight_unit: draft.weight_unit ?? set.weight_unit,
  reps: "reps" in draft ? (draft.reps ?? null) : set.reps,
  rir: "rir" in draft ? (draft.rir ?? null) : set.rir,
  duration_sec:
    "duration_sec" in draft
      ? (draft.duration_sec ?? null)
      : (set.duration_sec ?? null),
  distance_m:
    "distance_m" in draft
      ? (draft.distance_m ?? null)
      : (set.distance_m ?? null),
  done: draft.done ?? set.completed_at !== null,
});

/** True once the stored row shows everything the user changed. */
function caughtUp(set: WorkoutSet, draft: Draft): boolean {
  const stored = shownOf(set, {});
  const wanted = shownOf(set, draft);
  return (Object.keys(wanted) as (keyof Shown)[]).every(
    (k) => stored[k] === wanted[k],
  );
}

const editNumber = (n: number | null, locale: string) =>
  n === null
    ? ""
    : new Intl.NumberFormat(locale, {
        maximumFractionDigits: 2,
        useGrouping: false,
      }).format(n);

export function SetRow({
  set,
  label,
  kind,
  queue,
  onDelete,
  mode = null,
  assisted = false,
  carry = false,
  pr = false,
  onDoneChange,
}: {
  set: WorkoutSet;
  label: string;
  kind: ExerciseKind;
  queue: Queue;
  onDelete: (set: WorkoutSet) => void;
  /** A record set: ★ instead of ✓, plus text for screen readers. */
  assisted?: boolean;
  carry?: boolean;
  mode?: "duration" | "distance_duration" | null;
  pr?: boolean;
  /** The user ticked (true) or unticked (false) this set. */
  onDoneChange?: (
    done: boolean,
    setType: SetType,
    round: GroupRound | null,
  ) => void;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  // The row shows the user's values at once; writes catch up in order.
  const [draft, setDraft] = useState<Draft>({});
  const pending = useRef(0);
  const shown = shownOf(set, draft);
  // What the next tap builds on: updated by write() at once, synced after renders.
  const latest = useRef(shown);
  useLayoutEffect(() => {
    latest.current = shown;
  });
  const [menu, setMenu] = useState(false);
  const [rirOpen, setRirOpen] = useState(false);
  const prId = useId();

  // The unit the draft was typed in: when the stored row moves to another
  // (the card's unit switch), the draft no longer means anything.
  const draftUnit = useRef(set.weight_unit);
  useEffect(() => {
    if (
      pending.current === 0 &&
      Object.keys(draft).length > 0 &&
      (caughtUp(set, draft) || set.weight_unit !== draftUnit.current)
    ) {
      setDraft({});
    }
  }, [set, draft]);

  const write = (patch: Draft, fn: (ctx: DbContext) => Promise<unknown>) => {
    latest.current = { ...latest.current, ...patch };
    draftUnit.current = latest.current.weight_unit;
    setDraft((d) => ({ ...d, ...patch }));
    pending.current += 1;
    queue(async (ctx) => {
      try {
        await fn(ctx);
      } finally {
        pending.current -= 1;
      }
    });
  };
  const edit = (patch: SetPatch) => {
    // Mirror the completion rule in updateSet.
    const shownPatch: Draft = clearsMeasurement(patch)
      ? { ...patch, done: false }
      : patch;
    write(shownPatch, (ctx) => updateSet(ctx, set.id, patch));
  };

  const amount = (v: number | null) =>
    assisted && v !== null ? Math.abs(v) : v;
  const stored = (v: number | null) => (assisted && v ? -Math.abs(v) : v);
  const inputKind = assisted ? "weighted" : kind;
  const adjustWeight = (dir: 1 | -1) => {
    const cur = latest.current;
    edit({
      weight_value: stored(
        stepWeight(amount(cur.weight_value), cur.weight_unit, dir, inputKind),
      ),
    });
  };
  const weightText = formatWeight(
    amount(shown.weight_value),
    inputKind,
    locale,
  );
  const isBw = kind === "bodyweight" && weightText === "BW";
  const weightLabel =
    weightText === ""
      ? t("log.empty")
      : isBw
        ? "BW"
        : `${weightText} ${shown.weight_unit}`;
  const canFinish = canComplete(shown, mode);
  const warmup = shown.set_type === "warmup";

  return (
    <div
      role="group"
      id={"workout-set-" + set.id}
      tabIndex={-1}
      aria-label={t("log.set", { label })}
      className={`@container/set focus:outline-2 focus:outline-accent flex flex-wrap items-center gap-1 rounded-xl px-0.5 ${shown.done ? "bg-accent/10" : ""}`}
    >
      <button
        type="button"
        aria-label={t("log.setOptions", { label })}
        onClick={() => {
          setMenu(true);
        }}
        className="h-11 w-11 shrink-0 rounded-lg text-sm font-semibold text-muted"
      >
        {label}
        <span aria-hidden="true" className="ml-0.5 text-xs">
          ▾
        </span>
      </button>
      {(!mode || carry) && (
        <Stepper
          label={t(assisted ? "log.assistance" : "log.weight")}
          valueLabel={t(assisted ? "log.assistanceValue" : "log.weightValue", {
            value: weightLabel,
          })}
          display={weightText}
          {...(isBw ? {} : { unit: shown.weight_unit })}
          decLabel={t(assisted ? "log.assistanceDown" : "log.weightDown")}
          incLabel={t(assisted ? "log.assistanceUp" : "log.weightUp")}
          invalidLabel={t("log.invalid")}
          editText={editNumber(amount(shown.weight_value), locale)}
          inputMode="decimal"
          parse={(text) => parseWeightInput(text, kind)}
          compactWeight
          onStep={adjustWeight}
          onCommit={(value) => {
            edit({ weight_value: stored(value) });
          }}
        />
      )}
      {mode ? (
        (["duration_sec", "distance_m"] as const).map((field) => {
          if (field === "distance_m" && mode === "duration") return null;
          const title = t(`measures.${field}`);
          const value = String(shown[field] ?? "");
          const unit = field === "duration_sec" ? "s" : "m";
          return (
            <Stepper
              key={field}
              compactWeight
              label={title}
              valueLabel={title + ", " + (value || t("log.empty"))}
              display={value || "–"}
              unit={unit}
              decLabel={t("measures.decrease", { field: title })}
              incLabel={t("measures.increase", { field: title })}
              invalidLabel={t("log.invalid")}
              editText={value}
              inputMode="numeric"
              parse={(text) =>
                text.trim() === ""
                  ? { ok: true, value: null }
                  : /^\d{1,7}$/.test(text.trim())
                    ? { ok: true, value: Number(text) }
                    : { ok: false }
              }
              onStep={(dir) => {
                edit({
                  [field]: Math.min(
                    9999999,
                    Math.max(
                      0,
                      (latest.current[field] ?? 0) +
                        dir * (field === "duration_sec" ? 5 : 100),
                    ),
                  ),
                });
              }}
              onCommit={(n) => {
                edit({ [field]: n });
              }}
            />
          );
        })
      ) : (
        <>
          {" "}
          <Stepper
            label={t("log.reps")}
            valueLabel={t("log.repsValue", {
              value: shown.reps === null ? t("log.empty") : String(shown.reps),
            })}
            display={shown.reps === null ? "" : String(shown.reps)}
            decLabel={t("log.repsDown")}
            incLabel={t("log.repsUp")}
            invalidLabel={t("log.invalid")}
            editText={shown.reps === null ? "" : String(shown.reps)}
            inputMode="numeric"
            parse={parseRepsInput}
            onStep={(dir) => {
              const reps = Math.max(0, (latest.current.reps ?? 0) + dir);
              edit({ reps });
            }}
            onCommit={(value) => {
              edit({ reps: value });
            }}
          />
          {warmup ? (
            <span className="w-11 shrink-0" />
          ) : (
            <button
              type="button"
              aria-label={
                shown.rir === null
                  ? t("log.rirNone")
                  : t("log.rirValue", { value: shown.rir })
              }
              onClick={() => {
                setRirOpen(true);
              }}
              className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-lg leading-tight"
            >
              <span className="text-[0.6rem] text-muted" aria-hidden="true">
                {t("log.rir")}
              </span>
              <span className="text-sm" aria-hidden="true">
                {shown.rir === null ? "–" : shown.rir}
              </span>
            </button>
          )}
        </>
      )}
      <button
        type="button"
        aria-label={t("log.done")}
        aria-pressed={shown.done}
        {...(pr && shown.done ? { "aria-describedby": prId } : {})}
        disabled={!shown.done && !canFinish}
        onClick={() => {
          const next = !latest.current.done;
          const type = latest.current.set_type;
          write({ done: next }, async (ctx) => {
            const round = await setDone(ctx, set.id, next);
            onDoneChange?.(next, type, round);
          });
        }}
        className={`set-complete ml-auto flex h-11 w-11 shrink-0 items-center justify-center text-lg font-bold disabled:opacity-30 ${
          shown.done
            ? "rounded-full bg-accent text-on-accent"
            : "rounded-xl border border-border text-muted"
        }`}
      >
        <span aria-hidden="true">{pr && shown.done ? "★" : "✓"}</span>
      </button>
      {pr && shown.done && (
        <span id={prId} className="sr-only">
          {t("history.pr")}
        </span>
      )}
      {menu && (
        <Menu
          label={t("log.setOptions", { label })}
          onClose={() => {
            setMenu(false);
          }}
          entries={[
            ...SetTypeSchema.options.map((type) => ({
              kind: "radio" as const,
              label: t(`log.setType.${type}`),
              checked: shown.set_type === type,
              onSelect: () => {
                edit(
                  type === "warmup"
                    ? { set_type: type, rir: null }
                    : { set_type: type },
                );
              },
            })),
            ...(mode && !carry
              ? []
              : [
                  {
                    kind: "item" as const,
                    label: t(
                      assisted ? "log.assistanceDown" : "log.weightDown",
                    ),
                    onSelect: () => {
                      adjustWeight(-1);
                    },
                  },
                  {
                    kind: "item" as const,
                    label: t(assisted ? "log.assistanceUp" : "log.weightUp"),
                    onSelect: () => {
                      adjustWeight(1);
                    },
                  },
                ]),
            {
              kind: "item" as const,
              label: t("log.deleteSet"),
              danger: true,
              onSelect: () => {
                onDelete(set);
              },
            },
          ]}
        />
      )}
      {rirOpen && (
        <RirPicker
          value={shown.rir}
          onClose={() => {
            setRirOpen(false);
          }}
          onPick={(rir) => {
            edit({ rir });
          }}
        />
      )}
    </div>
  );
}
