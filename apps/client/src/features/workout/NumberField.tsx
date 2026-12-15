import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Parsed } from "./weight.ts";

const DEBOUNCE_MS = 400;

type Props = {
  label: string;
  invalidLabel: string;
  initialText: string;
  inputMode: "decimal" | "numeric";
  parse: (text: string) => Parsed;
  /** Called with each valid value worth saving: debounced while typing, then on Enter or blur. */
  onCommit: (value: number | null) => void;
  /** Leaves edit mode. `cancelled` after Escape. */
  onDone: (cancelled: boolean) => void;
};

/** Inline numeric input. Invalid text is flagged and never saved. */
export function NumberField(p: Props) {
  const [text, setText] = useState(p.initialText);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // The value from before this edit: the prop follows the saves we make.
  const [initial] = useState(() => p.parse(p.initialText));
  const lastCommitted = useRef<Parsed>(initial);
  const ref = useRef<HTMLInputElement>(null);
  const parsed = p.parse(text);

  // Latest text and props for the unmount flush below.
  const latest = useRef({ text, parse: p.parse, onCommit: p.onCommit });
  useLayoutEffect(() => {
    latest.current = { text, parse: p.parse, onCommit: p.onCommit };
  });
  const cancelled = useRef(false);

  useEffect(() => {
    ref.current?.select();
    return () => {
      clearTimeout(timer.current);
      // Closing the screen mid-typing (no blur) still saves a valid value.
      if (cancelled.current) return;
      const value = latest.current.parse(latest.current.text);
      const last = lastCommitted.current;
      if (value.ok && !(last.ok && last.value === value.value)) {
        lastCommitted.current = value;
        latest.current.onCommit(value.value);
      }
    };
  }, []);

  const commit = (value: Parsed) => {
    clearTimeout(timer.current);
    const last = lastCommitted.current;
    if (!value.ok || (last.ok && last.value === value.value)) return;
    lastCommitted.current = value;
    p.onCommit(value.value);
  };

  return (
    <input
      ref={ref}
      type="text"
      inputMode={p.inputMode}
      autoComplete="off"
      aria-label={p.label}
      aria-invalid={!parsed.ok}
      aria-description={parsed.ok ? undefined : p.invalidLabel}
      value={text}
      onChange={(e) => {
        const next = e.target.value;
        setText(next);
        clearTimeout(timer.current);
        const value = p.parse(next);
        if (value.ok) {
          timer.current = setTimeout(() => {
            commit(value);
          }, DEBOUNCE_MS);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commit(parsed);
          p.onDone(false);
        } else if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          clearTimeout(timer.current);
          cancelled.current = true;
          // Undo anything the debounce already saved during this edit.
          commit(initial);
          p.onDone(true);
        }
      }}
      onBlur={() => {
        commit(parsed);
        p.onDone(false);
      }}
      className={`h-11 w-full min-w-0 rounded-lg border bg-bg px-1 text-center tabular-nums ${
        parsed.ok ? "border-accent" : "border-danger"
      }`}
    />
  );
}
