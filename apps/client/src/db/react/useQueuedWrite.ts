import { useCallback, useContext, useRef } from "react";
import type { DbContext } from "../context.ts";
import { notifyDbChanged } from "./changes.ts";
import { DbWriteErrorContext } from "./context.ts";
import { useDb } from "./hooks.ts";

/**
 * Write queue for edits that must all land (stepper taps, typed values):
 * writes run one after another in call order and none is dropped, unlike
 * useDbAction. Each refreshes live queries; failures go to the app-wide
 * write-error handler and the queue carries on.
 */
export function useQueuedWrite(): (
  fn: (ctx: DbContext) => Promise<unknown>,
) => void {
  const ctx = useDb();
  const onWriteError = useContext(DbWriteErrorContext);
  const tail = useRef<Promise<void>>(Promise.resolve());
  return useCallback(
    (fn: (ctx: DbContext) => Promise<unknown>) => {
      tail.current = tail.current.then(async () => {
        try {
          await fn(ctx);
        } catch (error: unknown) {
          onWriteError(error);
        } finally {
          notifyDbChanged();
        }
      });
    },
    [ctx, onWriteError],
  );
}
