import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Session } from "../features/auth/session.ts";
import { useDb, useDbQuery } from "../db/react/hooks.ts";
import { subscribeDbChanges } from "../db/react/changes.ts";
import { ActiveWorkout, syncState } from "./diary.ts";
import { pauseSync, runSync } from "./run.ts";

export function BackgroundSync({ session }: { session: Session }) {
  const ctx = useDb();
  useEffect(() => {
    let live = true;
    function attempt() {
      if (live && navigator.onLine && !document.hidden)
        void runSync(ctx, session).catch(() => undefined);
    }
    attempt();
    const interval = setInterval(attempt, 300000);
    window.addEventListener("online", attempt);
    document.addEventListener("visibilitychange", attempt);
    // A completed or discarded workout leaves the active state.
    let active = false;
    function check() {
      void ctx.db
        .all(
          "SELECT 1 FROM workouts WHERE ended_at IS NULL AND deleted_at IS NULL LIMIT 1",
        )
        .then((rows) => {
          if (active && !rows.length) attempt();
          active = rows.length > 0;
        })
        .catch(() => undefined);
    }
    check();
    const unsubscribe = subscribeDbChanges(check);
    return () => {
      live = false;
      unsubscribe();
      clearInterval(interval);
      window.removeEventListener("online", attempt);
      document.removeEventListener("visibilitychange", attempt);
    };
  }, [ctx, session]);
  return null;
}

export function SyncControls({
  session,
  owner,
}: {
  session: Session;
  owner: string;
}) {
  const ctx = useDb();
  const { t } = useTranslation();
  const { data, loading } = useDbQuery((c) => syncState(c.db), []);
  const [status, setStatus] = useState<
    "idle" | "pending" | "failed" | "active"
  >("idle");
  if (loading && !data) return null;
  if (data && owner !== data.owner) return <p>{t("sync.other")}</p>;
  async function perform(pause: boolean) {
    setStatus("pending");
    try {
      if (pause) await pauseSync(ctx, owner);
      else await runSync(ctx, session, owner);
      setStatus("idle");
    } catch (error) {
      setStatus(error instanceof ActiveWorkout ? "active" : "failed");
    }
  }
  return (
    <div className="space-y-2 rounded-2xl bg-bg p-3 text-sm">
      <p>{t(data?.enabled ? "sync.enabled" : "sync.consent")}</p>
      {data?.last_sync_at && (
        <p className="text-muted">
          {t("sync.last", {
            time: new Date(data.last_sync_at).toLocaleString(),
          })}
        </p>
      )}
      {status !== "idle" && <p role="status">{t(`sync.${status}`)}</p>}
      <div className="flex flex-wrap gap-2">
        <button
          className="action action-primary"
          disabled={status === "pending"}
          onClick={() => {
            void perform(false);
          }}
        >
          {t(data?.enabled ? "sync.now" : "sync.enable")}
        </button>
        {!!data?.enabled && (
          <button
            className="action action-tonal"
            disabled={status === "pending"}
            onClick={() => {
              void perform(true);
            }}
          >
            {t("sync.pause")}
          </button>
        )}
      </div>
    </div>
  );
}
