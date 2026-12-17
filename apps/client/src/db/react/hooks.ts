import {
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { PersistenceError } from "../errors.ts";
import type { DbContext } from "../context.ts";
import { dbVersion, notifyDbChanged, subscribeDbChanges } from "./changes.ts";
import { DbReactContext, DbWriteErrorContext } from "./context.ts";

export function useDb(): DbContext {
  const ctx = useContext(DbReactContext);
  if (ctx === null) throw new Error("useDb must be used inside <DbProvider>");
  return ctx;
}

export type DbQueryResult<T> = {
  data: T | undefined;
  error: unknown;
  loading: boolean;
};

/**
 * Runs `fn` and re-runs it when `deps` change or the DB changes. Results of
 * a superseded run are dropped. Keeps the last data while refreshing (and
 * when a refresh fails). A failure with no data yet is thrown, for the
 * route's error screen.
 */
export function useDbQuery<T>(
  fn: (ctx: DbContext) => Promise<T>,
  deps: readonly unknown[],
): DbQueryResult<T> {
  const ctx = useDb();
  const version = useSyncExternalStore(subscribeDbChanges, dbVersion);
  const [result, setResult] = useState<DbQueryResult<T>>({
    data: undefined,
    error: undefined,
    loading: true,
  });

  useEffect(() => {
    let live = true;
    fn(ctx).then(
      (data) => {
        if (live) setResult({ data, error: undefined, loading: false });
      },
      (error: unknown) => {
        if (live) setResult((r) => ({ data: r.data, error, loading: false }));
      },
    );
    return () => {
      live = false;
    };
    // `fn` is intentionally excluded: callers pass inline closures and
    // declare what they depend on in `deps`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx, version, ...deps]);

  // Nothing to show: the route's error screen offers Try again. With
  // earlier data on screen, a failed refresh keeps it.
  if (result.error !== undefined && result.data === undefined)
    throw result.error instanceof Error
      ? result.error
      : new Error("Query failed", { cause: result.error });
  return result;
}

/** Runs a write, then tells live queries to refresh (also when it fails). */
export function useDbWrite(): <T>(
  fn: (ctx: DbContext) => Promise<T>,
) => Promise<T> {
  const ctx = useDb();
  const onWriteError = useContext(DbWriteErrorContext);
  return useCallback(
    async <T>(fn: (ctx: DbContext) => Promise<T>): Promise<T> => {
      try {
        return await fn(ctx);
      } catch (error) {
        // Import and backup handlers catch ordinary failures locally.
        if (error instanceof PersistenceError) onWriteError(error);
        throw error;
      } finally {
        notifyDbChanged();
      }
    },
    [ctx, onWriteError],
  );
}

export type DbAction = {
  /** True while a write started by `run` is in flight. */
  pending: boolean;
  /**
   * Fire-and-forget write for event handlers. Ignored while another is in
   * flight (no double taps). On failure the app-wide write-error handler
   * takes over; `onDone` runs only on success.
   */
  run: <T>(
    fn: (ctx: DbContext) => Promise<T>,
    onDone?: (value: T) => void,
  ) => void;
};

export function useDbAction(): DbAction {
  const write = useDbWrite();
  const onWriteError = useContext(DbWriteErrorContext);
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const run = useCallback(
    <T>(fn: (ctx: DbContext) => Promise<T>, onDone?: (value: T) => void) => {
      if (busy.current) return;
      busy.current = true;
      setPending(true);
      write(fn).then(
        (value) => {
          busy.current = false;
          setPending(false);
          onDone?.(value);
        },
        (error: unknown) => {
          busy.current = false;
          setPending(false);
          if (!(error instanceof PersistenceError)) onWriteError(error);
        },
      );
    },
    [write, onWriteError],
  );
  return { pending, run };
}
