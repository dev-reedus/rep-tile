import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Popup } from "../../components/Popup.tsx";
import { ChevronLeftIcon } from "../../components/icons.tsx";
import { useBackHandler } from "../../platform/backHandlers.ts";
import { loadLicenses, type LicenseEntry } from "./licenses.ts";

/** Every library the app ships, and each one's full license text. */
export function LicensesSheet({
  onClose,
  load = loadLicenses,
}: {
  onClose: () => void;
  load?: () => Promise<LicenseEntry[]>;
}) {
  const { t } = useTranslation();
  const [entries, setEntries] = useState<LicenseEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  // Bumped by Try again to run the load once more.
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  // The entry to focus again when Back returns to the list.
  const returnTo = useRef<number | null>(null);
  const body = useRef<HTMLDivElement>(null);
  // In a license, Android Back returns to the list (above the sheet's own).
  useBackHandler(() => {
    setOpen(null);
  }, open !== null);

  useEffect(() => {
    let live = true;
    load().then(
      (list) => {
        if (live) setEntries(list);
      },
      () => {
        // E.g. the chunk is gone after an update without the service worker.
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [load, attempt]);

  useEffect(() => {
    if (open !== null) {
      body.current?.querySelector<HTMLElement>("[data-detail]")?.focus();
    } else if (returnTo.current !== null) {
      body.current
        ?.querySelector<HTMLElement>(
          `[data-entry="${String(returnTo.current)}"]`,
        )
        ?.focus();
      returnTo.current = null;
    }
  }, [open]);

  const label = (e: LicenseEntry) =>
    t("about.licenseOf", {
      name: e.name,
      version: e.version,
      license: e.license,
    });
  const entry = open === null ? undefined : entries?.[open];

  return (
    <Popup size="document" label={t("about.licenses")} onClose={onClose}>
      <div ref={body} className="flex flex-col gap-3 p-2">
        {/* Focus starts at the top, not on Close at the bottom. */}
        <h2
          data-autofocus
          tabIndex={-1}
          className="text-lg font-semibold sm:text-xl outline-none"
        >
          {t("about.licenses")}
        </h2>
        {failed ? (
          <button
            type="button"
            onClick={() => {
              setFailed(false);
              setAttempt((n) => n + 1);
            }}
            className="min-h-11 self-start rounded-xl px-4 font-medium text-accent"
          >
            {t("common.retry")}
          </button>
        ) : entries === null ? (
          <p role="status" className="text-muted">
            {t("common.loading")}
          </p>
        ) : entry === undefined ? (
          <ul className="flex flex-col">
            {entries.map((e, i) => (
              <li key={`${e.name}@${e.version}`}>
                <button
                  type="button"
                  data-entry={i}
                  onClick={() => {
                    returnTo.current = i;
                    setOpen(i);
                  }}
                  className="min-h-11 w-full rounded-lg px-2 text-left text-sm break-words"
                >
                  {label(e)}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => {
                setOpen(null);
              }}
              className="flex min-h-11 items-center gap-1 self-start rounded-lg pr-3 text-accent"
            >
              <ChevronLeftIcon />
              {t("about.back")}
            </button>
            <h3
              data-detail
              tabIndex={-1}
              className="font-medium break-words outline-none"
            >
              {label(entry)}
            </h3>
            {entry.author !== null && (
              <p className="text-sm text-muted">{entry.author}</p>
            )}
            {entry.text === null ? (
              <p className="text-sm">{t("about.noText")}</p>
            ) : (
              <div className="text-xs break-words whitespace-pre-wrap sm:text-sm sm:leading-relaxed">
                {entry.text}
              </div>
            )}
            {entry.notice !== null && (
              <div className="border-t border-border pt-2 text-xs break-words whitespace-pre-wrap sm:text-sm sm:leading-relaxed">
                {entry.notice}
              </div>
            )}
            {entry.homepage !== null && (
              <a
                href={entry.homepage}
                target="_blank"
                rel="noreferrer"
                className="text-sm text-accent underline"
              >
                {t("about.homepage")}{" "}
                <span className="sr-only">{t("credits.external")}</span>
              </a>
            )}
          </div>
        )}
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 w-full rounded-xl bg-bg font-medium"
        >
          {t("credits.close")}
        </button>
      </div>
    </Popup>
  );
}
