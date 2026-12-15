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

/** One undo toast at a time for 6 s; a newer offer replaces the older one. */
export function useUndo(): {
  offer: (message: string, undo: () => void) => void;
  toast: ReactNode;
} {
  const [current, setCurrent] = useState<Offer | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const seq = useRef(0);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );

  const offer = useCallback((message: string, undo: () => void) => {
    clearTimeout(timer.current);
    seq.current += 1;
    setCurrent({ key: seq.current, message, undo });
    timer.current = setTimeout(() => {
      setCurrent(null);
    }, UNDO_MS);
  }, []);

  const toast =
    current === null ? null : (
      <UndoToast
        key={current.key}
        message={current.message}
        onUndo={() => {
          clearTimeout(timer.current);
          setCurrent(null);
          current.undo();
        }}
      />
    );
  return { offer, toast };
}
