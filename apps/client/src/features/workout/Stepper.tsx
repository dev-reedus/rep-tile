import { useState } from "react";
import { NumberField } from "./NumberField.tsx";
import type { Parsed } from "./weight.ts";

type Props = {
  /** Field name, e.g. "Weight": the input's label. */
  label: string;
  /** Accessible name of the value button, e.g. "Weight, 100 kg". */
  valueLabel: string;
  display: string;
  unit?: string;
  decLabel: string;
  incLabel: string;
  invalidLabel: string;
  editText: string;
  inputMode: "decimal" | "numeric";
  parse: (text: string) => Parsed;
  onStep: (dir: 1 | -1) => void;
  onCommit: (value: number | null) => void;
  /** Width class of the value area. */
  valueWidth: string;
};

const stepClass =
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-bg text-xl text-muted active:bg-border";

/** [−] value [+]; tapping the value turns it into an input. */
export function Stepper(p: Props) {
  const [editing, setEditing] = useState(false);
  return (
    <div className="flex items-center gap-0.5">
      <button
        type="button"
        aria-label={p.decLabel}
        className={stepClass}
        onClick={() => {
          p.onStep(-1);
        }}
      >
        <span aria-hidden="true">−</span>
      </button>
      <div className={p.valueWidth}>
        {editing ? (
          <NumberField
            label={p.label}
            invalidLabel={p.invalidLabel}
            initialText={p.editText}
            inputMode={p.inputMode}
            parse={p.parse}
            onCommit={p.onCommit}
            onDone={() => {
              setEditing(false);
            }}
          />
        ) : (
          <button
            type="button"
            aria-label={p.valueLabel}
            onClick={() => {
              setEditing(true);
            }}
            className="flex h-11 w-full flex-col items-center justify-center rounded-lg leading-tight tabular-nums"
          >
            <span className="text-[0.95rem] font-semibold">
              {p.display === "" ? "–" : p.display}
            </span>
            {p.unit !== undefined && p.display !== "" && (
              <span className="text-[0.65rem] text-muted">{p.unit}</span>
            )}
          </button>
        )}
      </div>
      <button
        type="button"
        aria-label={p.incLabel}
        className={stepClass}
        onClick={() => {
          p.onStep(1);
        }}
      >
        <span aria-hidden="true">+</span>
      </button>
    </div>
  );
}
