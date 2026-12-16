import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { NOTE_MAX } from "./notes.ts";

const DEBOUNCE_MS = 400;
const MAX_ROWS = 8;

/**
 * A short free-text note. Saves debounced while typing, then on blur, and
 * on unmount if anything is still unsaved (closing the screen mid-typing).
 * Grows with its lines.
 */
export function NoteField({
  label,
  initial,
  autoFocus = false,
  onSave,
  onEmptyBlur,
  onFocus,
}: {
  label: string;
  initial: string;
  autoFocus?: boolean;
  onSave: (text: string) => void;
  /** Focus left with nothing but blanks in the field. */
  onEmptyBlur?: () => void;
  onFocus?: () => void;
}) {
  const [text, setText] = useState(initial);
  const ref = useRef<HTMLTextAreaElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastSaved = useRef(initial);
  const latest = useRef({ text, onSave });
  useLayoutEffect(() => {
    latest.current = { text, onSave };
  });

  const save = () => {
    clearTimeout(timer.current);
    const { text: now, onSave: send } = latest.current;
    if (now === lastSaved.current) return;
    lastSaved.current = now;
    send(now);
  };

  // The app going to the background may be the last chance (iOS can close
  // it there): save what's typed at once.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState !== "hidden") return;
      clearTimeout(timer.current);
      const { text: now, onSave: send } = latest.current;
      if (now === lastSaved.current) return;
      lastSaved.current = now;
      send(now);
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
    };
  }, []);

  useEffect(() => {
    if (autoFocus) ref.current?.focus();
    return () => {
      clearTimeout(timer.current);
      const { text: now, onSave: send } = latest.current;
      if (now !== lastSaved.current) {
        lastSaved.current = now;
        send(now);
      }
    };
    // Mount/unmount only: autoFocus applies when the field appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rows = Math.min(MAX_ROWS, Math.max(1, text.split("\n").length));

  return (
    <textarea
      ref={ref}
      aria-label={label}
      value={text}
      rows={rows}
      maxLength={NOTE_MAX}
      autoComplete="off"
      onChange={(e) => {
        const next = e.target.value;
        setText(next);
        latest.current = { ...latest.current, text: next };
        clearTimeout(timer.current);
        timer.current = setTimeout(save, DEBOUNCE_MS);
      }}
      onFocus={onFocus}
      onBlur={() => {
        save();
        if (latest.current.text.trim() === "") onEmptyBlur?.();
      }}
      className="min-h-11 w-full resize-none break-words rounded-lg border border-border bg-bg px-2 py-2.5 text-sm [field-sizing:content]"
    />
  );
}
