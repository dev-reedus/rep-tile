import { useEffect, useRef } from "react";

/**
 * Open sheets and dialogs, innermost last. Android's hardware Back closes
 * the top one before it steps back through the app's history.
 */
const stack: (() => void)[] = [];

/** Registers a Back action; returns its removal. */
export function pushBackHandler(fn: () => void): () => void {
  stack.push(fn);
  return () => {
    const i = stack.lastIndexOf(fn);
    if (i >= 0) stack.splice(i, 1);
  };
}

/** Runs the top Back action; false when nothing is open. */
export function handleBack(): boolean {
  const top = stack.at(-1);
  if (top === undefined) return false;
  top();
  return true;
}

/** While mounted (and `active`), Android Back runs `fn` (its latest version). */
export function useBackHandler(fn: () => void, active = true): void {
  const latest = useRef(fn);
  useEffect(() => {
    latest.current = fn;
  });
  useEffect(() => {
    if (!active) return undefined;
    return pushBackHandler(() => {
      latest.current();
    });
  }, [active]);
}
