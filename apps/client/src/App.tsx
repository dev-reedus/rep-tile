import { BackgroundSync } from "./sync/SyncControls.tsx";
import { accounts } from "./features/auth/AccountSettings.tsx";
import { WelcomeScreen } from "./features/auth/WelcomeScreen.tsx";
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
  /** In the native app (an update comes from the store). */
  native?: boolean;
};

/** Set before a reload for an update; still set if the same screen comes back. */
const RELOAD_TRIED = "reptile-update-reload";

function sessionFlag(): Storage | null {
  try {
    return globalThis.sessionStorage;
  } catch {
    return null;
  }
}

async function bootAndApply(deps: BootDeps): Promise<BootState> {
  const state = await boot(deps);
  if (state.status === "ready") await applyPreferences(state.ctx);
  return state;
}

/** Opens the database, then renders the app; boot screens until then. */
export function App({ bootDeps, children, onReload, native = false }: Props) {
  const [i18nReady, setI18nReady] = useState(false);
  const [state, setState] = useState<BootState>({ status: "opening" });
  const [attempt, setAttempt] = useState(0);
  const [writeFailed, setWriteFailed] = useState(false);

  // The lock is requested once per page: a retry (or StrictMode's double
  // effect run) must not ask again and find its own lock taken. Try again on
  // the locked screen asks once more (forget), and a lock granted after
  // waiting for another tab counts as ours (grant).
  const lock = useRef<Promise<boolean> | null>(null);
  const deps = useMemo<BootDeps & { forget: () => void; grant: () => void }>(
    () => ({
      ...bootDeps,
      lock: () =>
        (lock.current ??= bootDeps.lock().catch((error: unknown) => {
          lock.current = null;
          throw error;
        })),
      forget: () => {
        lock.current = null;
      },
      grant: () => {
        lock.current = Promise.resolve(true);
      },
    }),
    [bootDeps],
  );
  const [reloadTried] = useState(
    () => sessionFlag()?.getItem(RELOAD_TRIED) === "1",
  );
  const waiting = useRef(false);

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

  useEffect(() => {
    if (state.status === "ready") sessionFlag()?.removeItem(RELOAD_TRIED);
    if (state.status !== "locked" || waiting.current) return;
    const wait = deps.waitForLock;
    if (wait === undefined) return;
    // Once per page: the request stays queued until the other tab closes.
    waiting.current = true;
    void wait().then(
      () => {
        deps.grant();
        setState({ status: "opening" });
        setAttempt((a) => a + 1);
      },
      (error: unknown) => {
        waiting.current = false;
        deps.forget();
        setState({ status: "error", error, newerSchema: false });
      },
    );
  }, [state.status, deps]);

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
          {accounts && !state.welcome && <BackgroundSync session={accounts} />}
          {state.welcome ? (
            <WelcomeScreen
              onDone={() => {
                setState({ ...state, welcome: false });
              }}
            />
          ) : (
            children
          )}
        </DbProvider>
      ) : (
        <BootScreen
          state={state}
          native={native}
          reloadTried={reloadTried}
          onRetry={() => {
            if (state.status === "locked") deps.forget();
            setState({ status: "opening" });
            setAttempt((a) => a + 1);
          }}
          onReload={() => {
            sessionFlag()?.setItem(RELOAD_TRIED, "1");
            if (onReload) onReload();
            else window.location.reload();
          }}
        />
      )}
    </div>
  );
}
