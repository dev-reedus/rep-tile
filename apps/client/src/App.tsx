import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { boot, type BootDeps, type BootState } from "./boot/boot.ts";
import { BootScreen, WriteFailedScreen } from "./boot/BootScreen.tsx";
import { applyPreferences } from "./boot/applyPreferences.ts";
import { DbProvider } from "./db/react/DbProvider.tsx";
import { initI18n } from "./i18n/i18n.ts";
import { resolveLanguage } from "./i18n/language.ts";

type Props = {
  bootDeps: BootDeps;
  children: ReactNode;
  /** "Reload to update" on the newer-schema screen. */
  onReload?: () => void;
};

async function bootAndApply(deps: BootDeps): Promise<BootState> {
  const state = await boot(deps);
  if (state.status === "ready") await applyPreferences(state.ctx);
  return state;
}

/** Opens the database, then renders the app; boot screens until then. */
export function App({ bootDeps, children, onReload }: Props) {
  const [i18nReady, setI18nReady] = useState(false);
  const [state, setState] = useState<BootState>({ status: "opening" });
  const [attempt, setAttempt] = useState(0);
  const [writeFailed, setWriteFailed] = useState(false);

  // The lock is requested once per page: a retry (or StrictMode's double
  // effect run) must not ask again and find its own lock taken.
  const deps = useMemo<BootDeps>(() => {
    let lock: Promise<boolean> | null = null;
    return {
      ...bootDeps,
      lock: () => (lock ??= bootDeps.lock()),
    };
  }, [bootDeps]);

  // One boot run per attempt, shared by repeated effect runs.
  const runs = useRef(new Map<number, Promise<BootState>>());

  useEffect(() => {
    void initI18n(resolveLanguage(null, navigator.languages)).then(() => {
      setI18nReady(true);
    });
  }, []);

  useEffect(() => {
    let run = runs.current.get(attempt);
    if (run === undefined) {
      run = bootAndApply(deps);
      runs.current.set(attempt, run);
    }
    let live = true;
    void run.then((next) => {
      if (live) setState(next);
    });
    return () => {
      live = false;
    };
  }, [attempt, deps]);

  return (
    <div data-testid="app-root" className="min-h-dvh bg-bg text-text">
      {!i18nReady ? null : writeFailed ? (
        // Memory and storage may differ now; only a reload is trustworthy.
        <WriteFailedScreen
          onReload={() => {
            window.location.reload();
          }}
        />
      ) : state.status === "ready" ? (
        <DbProvider
          ctx={state.ctx}
          onWriteError={(error: unknown) => {
            (
              globalThis as { console?: { error(...a: unknown[]): void } }
            ).console?.error("Write failed", error);
            setWriteFailed(true);
          }}
        >
          {children}
        </DbProvider>
      ) : (
        <BootScreen
          state={state}
          onRetry={() => {
            setState({ status: "opening" });
            setAttempt((a) => a + 1);
          }}
          onReload={
            onReload ??
            (() => {
              window.location.reload();
            })
          }
        />
      )}
    </div>
  );
}
