import { useTranslation } from "react-i18next";
import { Gecko } from "../components/Gecko.tsx";
import type { BootState } from "./boot.ts";

type Props = {
  state: Exclude<BootState, { status: "ready" }>;
  onRetry: () => void;
  onReload: () => void;
};

const button =
  "min-h-11 min-w-11 rounded-xl bg-accent px-5 font-semibold text-bg";

/** Full-screen splash, locked and error states shown before the DB is ready. */
export function BootScreen({ state, onRetry, onReload }: Props) {
  const { t } = useTranslation();
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 p-6 text-center">
      <Gecko />
      {state.status === "opening" && (
        <p className="text-muted" role="status">
          {t("boot.opening")}
        </p>
      )}
      {state.status === "locked" && <p>{t("boot.locked")}</p>}
      {state.status === "error" && state.newerSchema && (
        <>
          <p>{t("boot.newerSchema")}</p>
          <button type="button" className={button} onClick={onReload}>
            {t("boot.reload")}
          </button>
        </>
      )}
      {state.status === "error" && !state.newerSchema && (
        <>
          <p>{t("boot.error")}</p>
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
      <Gecko />
      <p role="alert">{t("boot.writeFailed")}</p>
      <button type="button" className={button} onClick={onReload}>
        {t("boot.reloadApp")}
      </button>
    </main>
  );
}
