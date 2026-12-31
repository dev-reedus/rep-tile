import { readWorkoutCsv } from "@reptile/shared";
import {
  previewCsv,
  importCsv,
  type CsvPreview,
  type CsvPlan,
} from "./importCsv.ts";
import { CsvPreviewSheet } from "./CsvPreviewSheet.tsx";
import { useRef, useState, type ChangeEvent } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { InfoIcon } from "../../components/icons.tsx";
import { Popup } from "../../components/Popup.tsx";
import {
  previewPurge,
  purgeDeleted,
  type PurgePreview,
} from "../../db/purge.ts";
import { getActiveWorkout } from "../../db/queries.ts";
import { useDb, useDbQuery, useDbWrite } from "../../db/react/hooks.ts";
import { getSetting } from "../../db/settings.ts";
import { isLanguage } from "../../i18n/language.ts";
import { usePlatform } from "../../platform/PlatformContext.tsx";
import { buildCsv } from "./exportCsv.ts";
import { buildExport, checkedBackupText } from "./exportJson.ts";
import {
  contentCounts,
  exportFileName,
  type ContentCounts,
  type ExportFile,
} from "./format.ts";
import {
  needsImportChoice,
  importExport,
  readExport,
  type ImportMode,
} from "./importJson.ts";
import { backupDue } from "./reminder.ts";
import { BusyIndicator } from "./BusyIndicator.tsx";
import { useBackup } from "./useBackup.ts";

// Parsing and validation hold several copies in memory. Keep large
// device-generated backups recoverable with an explicit opt-in.
const LARGE_BACKUP_MIB = 32;

type Job = "backup" | "csv" | "import" | "purge";

type SafetyAction =
  { kind: "replace"; file: ExportFile } | { kind: "csv"; plan: CsvPlan };
type Step =
  | { kind: "preview"; preview: CsvPreview }
  | { kind: "large"; file: File }
  | { kind: "idle" }
  | { kind: "purge"; preview: PurgePreview }
  | { kind: "choose"; file: ExportFile }
  | { kind: "confirmReplace"; file: ExportFile }
  // Web only: the download can't be confirmed, so the user checks it.
  | { kind: "copyCheck"; action: SafetyAction; name: string };

const button =
  "min-h-11 flex-1 rounded-xl border border-border px-4 text-left font-medium text-accent disabled:opacity-50";

/**
 * The safety copy's name, dated to the second: two replaces never overwrite
 * each other's copy, and a file left by an earlier install can't clash.
 */
function safetyName(now: Date, kind: SafetyAction["kind"]): string {
  const p = (n: number) => String(n).padStart(2, "0");
  const time = `${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}`;
  return exportFileName("json", now)
    .replace(
      /^reptile-/,
      kind === "csv" ? "reptile-before-import-" : "reptile-before-replace-",
    )
    .replace(/\.json$/, `-${time}.json`);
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
  const { backUp, confirmation, confirming } = useBackup();
  const last = useDbQuery((c) => getSetting(c, "last_backup_at"), []);
  const active = useDbQuery((c) => getActiveWorkout(c), []);
  const due = useDbQuery(
    (c) => backupDue(c, new Date(c.now()), { ignoreDismissed: true }),
    [],
  );
  const [job, setJob] = useState<Job | null>(null);
  const busy = job !== null || confirming;
  const busyRef = useRef(false);
  // `n` remounts the text, so the same message is announced again.
  const [message, setMessageState] = useState({ text: "", n: 0 });
  const setMessage = (text: string) => {
    setMessageState((m) => ({ text, n: m.n + 1 }));
  };
  const [info, setInfo] = useState<"backup" | "csv" | null>(null);
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const input = useRef<HTMLInputElement>(null);

  const retainedNotice = (count: number) =>
    count ? " " + t("data.purge.retained", { count }) : "";

  const counts = (c: ContentCounts) => ({
    workouts: t("data.count.workouts", { count: c.workouts }),
    plans: t("data.count.plans", { count: c.plans }),
    routines: t("data.count.routines", { count: c.routines }),
    exercises: t("data.count.exercises", { count: c.customExercises }),
  });

  /** One job at a time; any failure leaves the data as it was. */
  const task = (name: Job, fn: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setJob(name);
    setMessage("");
    fn()
      .catch((e: unknown) => {
        console.warn("[data] failed", e);
        setMessage(t("data.failed"));
      })
      .finally(() => {
        busyRef.current = false;
        setJob(null);
      });
  };

  const runImport = async (file: ExportFile, mode: ImportMode) => {
    const r = await write((c) => importExport(c, file, mode));
    if (r.ok) {
      const done = t("data.imported", counts(r.counts));
      setMessage(
        r.skippedSettings
          ? done + " " + t("data.skippedSettings", { count: r.skippedSettings })
          : done,
      );
    } else if (r.error === "workout_in_progress")
      setMessage(t("data.errors.workout"));
    else setMessage(t("data.errors.notBackup"));
  };

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.currentTarget.files?.[0];
    // Let the same file be picked again later.
    e.currentTarget.value = "";
    if (picked === undefined) return;
    if (picked.size > LARGE_BACKUP_MIB * 1024 * 1024) {
      setStep({ kind: "large", file: picked });
      return;
    }
    readFile(picked);
  };

  const readFile = (picked: File) => {
    task("import", async () => {
      const text = (await picked.text()).replace(/^\uFEFF/, "");
      if (!text.trimStart().startsWith("{")) {
        const diary = readWorkoutCsv(text);
        if (diary) {
          setStep({ kind: "preview", preview: await previewCsv(ctx, diary) });
          return;
        }
      }
      const read = readExport(text);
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
      if (await needsImportChoice(ctx))
        setStep({ kind: "choose", file: read.file });
      else await runImport(read.file, "merge");
    });
  };

  const apply = async (action: SafetyAction) => {
    if (action.kind === "replace") return runImport(action.file, "replace");
    const result = await write((c) => importCsv(c, action.plan));
    setMessage(result ? t("csvImport.done", result) : t("data.errors.workout"));
  };
  const withSafetyCopy = (action: SafetyAction) => {
    setStep({ kind: "idle" });
    task("import", async () => {
      let where: "documents" | "downloads";
      let name: string;
      try {
        const current = await buildExport(ctx);
        name = safetyName(new Date(current.exported_at), action.kind);
        const text = checkedBackupText(current);
        where = await files.keep({
          name,
          mime: "application/json",
          text,
        });
      } catch (e) {
        console.warn("[data] safety copy failed", e);
        setMessage(t("data.safetyFailed"));
        return;
      }
      if (where === "downloads") setStep({ kind: "copyCheck", action, name });
      else await apply(action);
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
    <fieldset className="card p-2">
      <legend className="px-3 pt-2 text-sm font-bold text-accent">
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
              task("backup", async () => {
                await backUp();
              });
            }}
          >
            {job === "backup" ? (
              <BusyIndicator label={t("data.backingUp")} />
            ) : (
              t("data.backup")
            )}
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
              task("csv", async () => {
                const lang = isLanguage(i18n.language) ? i18n.language : "en";
                await files.share({
                  name: exportFileName("csv", new Date(ctx.now())),
                  mime: "text/csv",
                  text: await buildCsv(ctx, lang),
                });
              });
            }}
          >
            {job === "csv" ? (
              <BusyIndicator label={t("data.exportingCsv")} />
            ) : (
              t("data.csv")
            )}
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
            {job === "import" ? (
              <BusyIndicator label={t("data.importing")} />
            ) : (
              t("data.import")
            )}
          </button>
          {/* Keeps the rows' buttons the same width. */}
          <span aria-hidden="true" className="min-w-11 shrink-0" />
        </div>
        <p className="px-4 text-sm text-muted">{t("csvImport.formats")}</p>
        <button
          type="button"
          className="min-h-11 rounded-xl px-4 text-left font-medium text-danger disabled:opacity-50"
          disabled={busy || active.loading || active.data != null}
          onClick={() => {
            task("purge", async () => {
              const preview = await previewPurge(ctx);
              if (preview.rows.length === 0)
                setMessage(
                  t("data.purge.empty") + retainedNotice(preview.retained),
                );
              else setStep({ kind: "purge", preview });
            });
          }}
        >
          {t("data.purge.open")}
        </button>
      </div>
      {step.kind === "purge" && (
        <ConfirmDialog
          danger
          title={t("data.purge.title")}
          body={
            t("data.purge.body", {
              summary: step.preview.rows
                .map(({ table, ids }) =>
                  t("data.purge." + table, { count: ids.length }),
                )
                .join(", "),
            }) + retainedNotice(step.preview.retained)
          }
          confirmLabel={t("data.purge.confirm")}
          cancelLabel={t("data.cancel")}
          onCancel={() => {
            setStep({ kind: "idle" });
          }}
          onConfirm={() => {
            setStep({ kind: "idle" });
            task("purge", async () => {
              const done = await write((c) => purgeDeleted(c, step.preview));
              setMessage(
                done
                  ? t("data.purge.done") + retainedNotice(step.preview.retained)
                  : t("data.purge.changed"),
              );
            });
          }}
        />
      )}
      <input
        ref={input}
        type="file"
        hidden
        aria-label={t("data.chooseFile")}
        onChange={onFile}
      />
      {/* Always rendered, so screen readers know the region before it speaks. */}
      <p role="status" className="px-3 text-sm">
        <span key={message.n} className="block py-2 empty:py-0">
          {message.text}
        </span>
      </p>

      {info !== null && (
        <Popup
          size="form"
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

      {step.kind === "large" && (
        <ConfirmDialog
          title={t("data.large.title")}
          body={t("data.large.body", { limit: LARGE_BACKUP_MIB })}
          confirmLabel={t("data.large.continue")}
          cancelLabel={t("data.cancel")}
          onCancel={() => {
            setStep({ kind: "idle" });
          }}
          onConfirm={() => {
            setStep({ kind: "idle" });
            readFile(step.file);
          }}
        />
      )}

      {step.kind === "preview" && (
        <CsvPreviewSheet
          preview={step.preview}
          close={() => {
            setStep({ kind: "idle" });
          }}
          confirm={(plan) => {
            withSafetyCopy({ kind: "csv", plan });
          }}
        />
      )}
      {step.kind === "choose" && (
        <Popup
          size="form"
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
                task("import", () => runImport(file, "merge"));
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

      {step.kind === "copyCheck" && (
        <ConfirmDialog
          title={t("data.copyCheck.title")}
          body={t(
            step.action.kind === "csv"
              ? "csvImport.check"
              : "data.copyCheck.body",
            { name: step.name },
          )}
          confirmLabel={t(
            step.action.kind === "csv"
              ? "csvImport.continue"
              : "data.copyCheck.continue",
          )}
          cancelLabel={t("data.cancel")}
          danger={step.action.kind === "replace"}
          onConfirm={() => {
            const { action } = step;
            setStep({ kind: "idle" });
            task("import", () => apply(action));
          }}
          onCancel={() => {
            setStep({ kind: "idle" });
          }}
        />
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
            withSafetyCopy({ kind: "replace", file: step.file });
          }}
          onCancel={() => {
            setStep({ kind: "idle" });
          }}
        />
      )}
      {confirmation && <ConfirmDialog {...confirmation} />}
    </fieldset>
  );
}
