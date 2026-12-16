import { useRef, useState, type ChangeEvent } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { InfoIcon } from "../../components/icons.tsx";
import { Popup } from "../../components/Popup.tsx";
import { getActiveWorkout } from "../../db/queries.ts";
import { useDb, useDbQuery, useDbWrite } from "../../db/react/hooks.ts";
import { getSetting } from "../../db/settings.ts";
import { isLanguage } from "../../i18n/language.ts";
import { usePlatform } from "../../platform/PlatformContext.tsx";
import { buildCsv } from "./exportCsv.ts";
import { buildExport } from "./exportJson.ts";
import {
  contentCounts,
  exportFileName,
  type ContentCounts,
  type ExportFile,
} from "./format.ts";
import {
  hasUserData,
  importExport,
  readExport,
  type ImportMode,
} from "./importJson.ts";
import { backupDue } from "./reminder.ts";
import { useBackup } from "./useBackup.ts";

type Step =
  | { kind: "idle" }
  | { kind: "choose"; file: ExportFile }
  | { kind: "confirmReplace"; file: ExportFile };

const button =
  "min-h-11 flex-1 rounded-xl border border-border px-4 text-left font-medium text-accent disabled:opacity-50";

/** The safety copy's name: dated to the minute, so two replaces never overwrite each other's copy. */
function safetyName(now: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return exportFileName("json", now)
    .replace(/^reptile-/, "reptile-before-replace-")
    .replace(/\.json$/, `-${p(now.getHours())}${p(now.getMinutes())}.json`);
}

function InfoButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-muted"
      onClick={onClick}
    >
      <InfoIcon />
    </button>
  );
}

/** Settings → Your data: back up, export CSV, import. */
export function DataSettings() {
  const { t, i18n } = useTranslation();
  const ctx = useDb();
  const write = useDbWrite();
  const { files } = usePlatform();
  const backUp = useBackup();
  const last = useDbQuery((c) => getSetting(c, "last_backup_at"), []);
  const active = useDbQuery((c) => getActiveWorkout(c), []);
  const due = useDbQuery(
    (c) => backupDue(c, new Date(c.now()), { ignoreDismissed: true }),
    [],
  );
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [message, setMessage] = useState("");
  const [info, setInfo] = useState<"backup" | "csv" | null>(null);
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const input = useRef<HTMLInputElement>(null);

  const counts = (c: ContentCounts) => ({
    workouts: t("data.count.workouts", { count: c.workouts }),
    routines: t("data.count.routines", { count: c.routines }),
    exercises: t("data.count.exercises", { count: c.customExercises }),
  });

  /** One job at a time; any failure leaves the data as it was. */
  const task = (fn: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setMessage("");
    fn()
      .catch((e: unknown) => {
        console.warn("[data] failed", e);
        setMessage(t("data.failed"));
      })
      .finally(() => {
        busyRef.current = false;
        setBusy(false);
      });
  };

  const runImport = async (file: ExportFile, mode: ImportMode) => {
    const r = await write((c) => importExport(c, file, mode));
    if (r.ok) setMessage(t("data.imported", counts(r.counts)));
    else if (r.error === "workout_in_progress")
      setMessage(t("data.errors.workout"));
    else setMessage(t("data.errors.notBackup"));
  };

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.currentTarget.files?.[0];
    // Let the same file be picked again later.
    e.currentTarget.value = "";
    if (picked === undefined) return;
    task(async () => {
      const read = readExport(await picked.text());
      if (!read.ok) {
        setMessage(
          t(
            read.error === "newer_version"
              ? "data.errors.newer"
              : "data.errors.notBackup",
          ),
        );
        return;
      }
      if (await hasUserData(ctx)) setStep({ kind: "choose", file: read.file });
      else await runImport(read.file, "merge");
    });
  };

  const replace = (file: ExportFile) => {
    setStep({ kind: "idle" });
    task(async () => {
      const current = await buildExport(ctx);
      try {
        await files.keep({
          name: safetyName(new Date(current.exported_at)),
          mime: "application/json",
          text: JSON.stringify(current),
        });
      } catch (e) {
        console.warn("[data] safety copy failed", e);
        setMessage(t("data.safetyFailed"));
        return;
      }
      await runImport(file, "replace");
    });
  };

  const lastText =
    typeof last.data === "string"
      ? t("data.lastBackup", {
          date: new Intl.DateTimeFormat(i18n.language, {
            dateStyle: "medium",
          }).format(new Date(last.data)),
        })
      : t("data.noBackup");

  return (
    <fieldset className="rounded-2xl bg-surface p-2">
      <legend className="px-3 pt-2 text-sm font-semibold text-muted">
        {t("data.title")}
      </legend>
      {!last.loading && (
        <p className="px-3 py-2 text-sm text-muted">{lastText}</p>
      )}
      {due.data === true && (
        <p className="px-3 pb-2 text-sm">{t("data.reminder.settings")}</p>
      )}
      <div className="flex flex-col gap-2 px-1 py-1">
        <div className="flex items-center gap-1">
          <button
            type="button"
            className={button}
            disabled={busy}
            onClick={() => {
              task(async () => {
                await backUp();
              });
            }}
          >
            {t("data.backup")}
          </button>
          <InfoButton
            label={t("data.aboutBackup")}
            onClick={() => {
              setInfo("backup");
            }}
          />
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className={button}
            disabled={busy}
            onClick={() => {
              task(async () => {
                const lang = isLanguage(i18n.language) ? i18n.language : "en";
                await files.share({
                  name: exportFileName("csv", new Date(ctx.now())),
                  mime: "text/csv",
                  text: await buildCsv(ctx, lang),
                });
              });
            }}
          >
            {t("data.csv")}
          </button>
          <InfoButton
            label={t("data.aboutCsv")}
            onClick={() => {
              setInfo("csv");
            }}
          />
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className={button}
            disabled={busy}
            onClick={() => {
              if (active.data != null) setMessage(t("data.errors.workout"));
              else input.current?.click();
            }}
          >
            {t("data.import")}
          </button>
          {/* Keeps the rows' buttons the same width. */}
          <span aria-hidden="true" className="min-w-11 shrink-0" />
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        hidden
        aria-label={t("data.chooseFile")}
        onChange={onFile}
      />
      <p role="status" className="px-3 py-2 text-sm empty:hidden">
        {message}
      </p>

      {info !== null && (
        <Popup
          label={t(info === "backup" ? "data.backup" : "data.csv")}
          onClose={() => {
            setInfo(null);
          }}
        >
          <p className="px-3 py-3">
            {t(info === "backup" ? "data.backupInfo" : "data.csvInfo")}
          </p>
          <button
            type="button"
            className="min-h-11 w-full rounded-xl px-4 font-medium text-accent"
            onClick={() => {
              setInfo(null);
            }}
          >
            {t("data.close")}
          </button>
        </Popup>
      )}

      {step.kind === "choose" && (
        <Popup
          label={t("data.importTitle")}
          onClose={() => {
            setStep({ kind: "idle" });
          }}
        >
          <div className="flex flex-col gap-2 p-2">
            <h2 className="px-1 text-lg font-semibold">
              {t("data.importTitle")}
            </h2>
            <p className="px-1">
              {t("data.fileHas", counts(contentCounts(step.file.data)))}
            </p>
            <p className="px-1 text-muted">{t("data.phoneHas")}</p>
            <button
              type="button"
              className={button}
              aria-describedby="data-merge-hint"
              onClick={() => {
                const { file } = step;
                setStep({ kind: "idle" });
                task(() => runImport(file, "merge"));
              }}
            >
              {t("data.merge")}
            </button>
            <p id="data-merge-hint" className="px-1 text-sm text-muted">
              {t("data.mergeHint")}
            </p>
            <button
              type="button"
              className={button}
              aria-describedby="data-replace-hint"
              onClick={() => {
                setStep({ kind: "confirmReplace", file: step.file });
              }}
            >
              {t("data.replace")}
            </button>
            <p id="data-replace-hint" className="px-1 text-sm text-muted">
              {t("data.replaceHint")}
            </p>
            <button
              type="button"
              className="min-h-11 rounded-xl px-4"
              onClick={() => {
                setStep({ kind: "idle" });
              }}
            >
              {t("data.cancel")}
            </button>
          </div>
        </Popup>
      )}

      {step.kind === "confirmReplace" && (
        <ConfirmDialog
          title={t("data.replaceTitle")}
          body={t(
            files.keepsIn === "documents"
              ? "data.replaceBodyDocuments"
              : "data.replaceBodyDownloads",
          )}
          confirmLabel={t("data.replaceConfirm")}
          cancelLabel={t("data.cancel")}
          danger
          onConfirm={() => {
            replace(step.file);
          }}
          onCancel={() => {
            setStep({ kind: "idle" });
          }}
        />
      )}
    </fieldset>
  );
}
