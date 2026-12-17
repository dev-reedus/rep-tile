import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useDbQuery, useDbWrite } from "../../db/react/hooks.ts";
import { backupDue, dismissReminder } from "./reminder.ts";
import { useBackup } from "./useBackup.ts";

/** A dismissible line on the Workout start screen when a backup is due. */
export function BackupReminder() {
  const { t } = useTranslation();
  const write = useDbWrite();
  const { backUp, confirmation } = useBackup();
  const due = useDbQuery((c) => backupDue(c, new Date(c.now())), []);
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  if (due.data !== true) return null;

  const run = (fn: () => Promise<unknown>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    fn()
      .catch((e: unknown) => {
        console.warn("[data] reminder action failed", e);
      })
      .finally(() => {
        busyRef.current = false;
        setBusy(false);
      });
  };

  return (
    <section
      aria-label={t("data.reminder.label")}
      className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl bg-surface px-4 py-2"
    >
      <p className="flex-1 basis-40 text-sm">{t("data.reminder.text")}</p>
      <div className="flex gap-1">
        <button
          type="button"
          disabled={busy}
          className="min-h-11 rounded-xl px-3 font-medium text-accent"
          onClick={() => {
            run(backUp);
          }}
        >
          {t("data.backup")}
        </button>
        <button
          type="button"
          disabled={busy}
          className="min-h-11 rounded-xl px-3 text-muted"
          onClick={() => {
            run(() => write(dismissReminder));
          }}
        >
          {t("data.reminder.later")}
        </button>
      </div>
      {confirmation && <ConfirmDialog {...confirmation} />}
    </section>
  );
}
