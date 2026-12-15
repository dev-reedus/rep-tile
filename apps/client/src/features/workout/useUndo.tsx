import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { UndoToast } from "./UndoToast.tsx";

const UNDO_MS = 6000;

type Offer = { key: number; message: string; undo: () => void };

/**
 * One undo message at a time for 6 s; a newer offer replaces the older one.
 * The countdown pauses while Undo has keyboard focus or the pointer is on
 * the message (WCAG 2.2.1).
 */
export function useUndo(label?: string): {
  offer: (message: string, undo: () => void) => void;
  toast: ReactNode;
} {
  const [current, setCurrent] = useState<Offer | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const remaining = useRef(UNDO_MS);
  const startedAt = useRef(0);
  const seq = useRef(0);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );

  const run = useCallback((ms: number) => {
    clearTimeout(timer.current);
    remaining.current = ms;
    startedAt.current = Date.now();
    timer.current = setTimeout(() => {
      setCurrent(null);
    }, ms);
  }, []);

  const offer = useCallback(
    (message: string, undo: () => void) => {
      seq.current += 1;
      setCurrent({ key: seq.current, message, undo });
      run(UNDO_MS);
    },
    [run],
  );

  const pause = useCallback(() => {
    clearTimeout(timer.current);
    remaining.current = Math.max(
      0,
      remaining.current - (Date.now() - startedAt.current),
    );
  }, []);
  const resume = useCallback(() => {
    run(Math.max(1000, remaining.current));
  }, [run]);

  const toast = (
    <UndoToast
      offer={current}
      label={label}
      onPause={pause}
      onResume={resume}
      onUndo={() => {
        clearTimeout(timer.current);
        const undo = current?.undo;
        setCurrent(null);
        undo?.();
      }}
    />
  );
  return { offer, toast };
}
