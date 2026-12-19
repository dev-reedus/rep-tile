import { createContext, useContext, useState, type ReactNode } from "react";
import { useDb } from "../../db/react/hooks.ts";
import { refreshStore } from "../../platform/refreshStore.ts";
import { BackgroundSync } from "../../sync/SyncControls.tsx";
import { syncState } from "../../sync/diary.ts";
import { pauseSync } from "../../sync/run.ts";
import {
  apiOrigin,
  AuthError,
  createSession,
  type Session,
} from "./session.ts";

const key = "reptile.customServer";
const configured = apiOrigin(
  import.meta.env.VITE_API_ORIGIN ??
    (import.meta.env.MODE === "development"
      ? "http://localhost:3001"
      : undefined),
);

function webOrigin() {
  const meta = document.head.querySelector<HTMLMetaElement>(
    'meta[name="reptile-api"]',
  );
  return meta ? apiOrigin(meta.content) : configured;
}

export function customOrigin(input: string) {
  const value = input.trim();
  if (!/^https:\/\/[^@/?#\\\s]+\/?$/i.test(value)) return null;
  try {
    return apiOrigin(new URL(value).origin);
  } catch {
    return null;
  }
}

function selectedOrigin(native: boolean, fallback: string | null) {
  if (!native) return fallback;
  try {
    const saved = localStorage.getItem(key);
    // An unreadable or damaged override must never select another server.
    return saved === null ? fallback : customOrigin(saved);
  } catch {
    return null;
  }
}

type Selection = {
  session: Session | null;
  defaultOrigin: string | null;
  select?: (next: string | null) => Promise<void>;
};
const AccountContext = createContext<Selection>({
  session: null,
  defaultOrigin: null,
});
export const useAccountServer = () => useContext(AccountContext);

export function AccountProvider({
  native,
  welcome,
  defaultOrigin = native ? configured : webOrigin(),
  children,
}: {
  native: boolean;
  welcome: boolean;
  defaultOrigin?: string | null;
  children: ReactNode;
}) {
  const ctx = useDb();
  function connect(origin: string | null) {
    return origin ? createSession(origin, refreshStore(origin)) : null;
  }
  const [session, setSession] = useState(() =>
    connect(selectedOrigin(native, defaultOrigin)),
  );

  async function select(next: string | null) {
    if (
      !native ||
      (next !== defaultOrigin && (!next || customOrigin(next) !== next))
    )
      throw new AuthError("invalid");
    if (session?.origin === next) return;
    await session?.requireSignedOut();
    const state = await syncState(ctx.db);
    if (state?.enabled) await pauseSync(ctx, state.owner);
    const replacement = connect(next);
    function commit() {
      try {
        if (next === defaultOrigin) localStorage.removeItem(key);
        else if (next) localStorage.setItem(key, next);
      } catch {
        throw new AuthError("storage");
      }
      setSession(replacement);
    }
    if (session) await session.requireSignedOut(commit);
    else commit();
  }
  return (
    <AccountContext.Provider
      value={{ session, defaultOrigin, select: native ? select : undefined }}
    >
      {session && !welcome && <BackgroundSync session={session} />}
      {children}
    </AccountContext.Provider>
  );
}
