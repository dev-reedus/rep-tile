import { useTranslation } from "react-i18next";
import { Gecko } from "../components/Gecko.tsx";
import type { BootState } from "./boot.ts";

type Props = {
  state: Exclude<BootState, { status: "ready" }>;
  onRetry: () => void;
  onReload: () => void;
  /** In the native app: an update comes from the store, not a reload. */
  native?: boolean;
  /** A reload for an update already ran and the same screen came back. */
  reloadTried?: boolean;
};

/** "Name: message" of a boot failure, for the error screen's details. */
function errorDetail(error: unknown): string {
  return error instanceof Error
    ? `${error.name}: ${error.message}`
    : String(error);
}

const button =
  "min-h-11 min-w-11 rounded-xl bg-accent px-5 font-semibold text-bg";

/** Full-screen splash, locked and error states shown before the DB is ready. */
export function BootScreen({
  state,
  onRetry,
  onReload,
  native = false,
  reloadTried = false,
}: Props) {
  const { t } = useTranslation();
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 p-6 text-center">
      <Gecko pose={state.status === "opening" ? "plates" : "search"} />
      {state.status === "opening" && (
        <p className="text-muted" role="status">
          {t("boot.opening")}
        </p>
      )}
      {state.status === "locked" && (
        <>
          <p role="status">{t("boot.locked")}</p>
          <button type="button" className={button} onClick={onRetry}>
            {t("common.retry")}
          </button>
        </>
      )}
      {state.status === "error" && state.newerSchema && native && (
        <p role="alert">{t("boot.newerSchemaNative")}</p>
      )}
      {state.status === "error" && state.newerSchema && !native && (
        <>
          <p role="alert">{t("boot.newerSchema")}</p>
          {reloadTried && (
            <p className="text-muted">{t("boot.newerSchemaStuck")}</p>
          )}
          <button type="button" className={button} onClick={onReload}>
            {t("boot.reload")}
          </button>
        </>
      )}
      {state.status === "error" && !state.newerSchema && (
        <>
          <p role="alert">{t("boot.error")}</p>
          <details className="max-w-sm text-left text-sm text-muted">
            <summary className="cursor-pointer">{t("boot.details")}</summary>
            <p className="mt-2 break-words">{errorDetail(state.error)}</p>
          </details>
          <button type="button" className={button} onClick={onRetry}>
            {t("common.retry")}
          </button>
        </>
      )}
    </main>
  );
}

/** A write failed: what's on screen may not be saved. Reloading re-reads storage. */
export function WriteFailedScreen({ onReload }: { onReload: () => void }) {
  const { t } = useTranslation();
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 p-6 text-center">
      <Gecko pose="search" />
      <p role="alert">{t("boot.writeFailed")}</p>
      <button type="button" className={button} onClick={onReload}>
        {t("boot.reloadApp")}
      </button>
    </main>
  );
}
