import { Fragment } from "react";
import { useTranslation } from "react-i18next";
import { Popup } from "../../components/Popup.tsx";
import { isLanguage } from "../../i18n/language.ts";
import { linkParts, PRIVACY } from "./privacy.ts";

/** A paragraph with its URLs as links that open in the browser. */
function Paragraph({ text, external }: { text: string; external: string }) {
  return (
    <p className="text-sm sm:text-base sm:leading-relaxed">
      {linkParts(text).map((part, i) =>
        part.url === undefined ? (
          <Fragment key={i}>{part.text}</Fragment>
        ) : (
          <a
            key={i}
            href={part.url}
            target="_blank"
            rel="noreferrer"
            className="break-all text-accent underline"
          >
            {part.text.replace(/^https:\/\//, "")}{" "}
            <span className="sr-only">{external}</span>
          </a>
        ),
      )}
    </p>
  );
}

/** The privacy policy, in the UI language (mirrored in /PRIVACY.md). */
export function PrivacySheet({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const lang = isLanguage(i18n.language) ? i18n.language : "en";
  const policy = PRIVACY[lang];
  return (
    <Popup size="document" label={t("about.privacy")} onClose={onClose}>
      <div className="flex flex-col gap-3 p-2 sm:gap-5">
        {/* Focus starts at the top, not on Close at the bottom. */}
        <h2
          data-autofocus
          tabIndex={-1}
          className="text-lg font-semibold sm:text-xl outline-none"
        >
          {policy.title}
        </h2>
        <p className="text-sm text-muted">
          {t("about.updated", { date: PRIVACY.updated })}
        </p>
        {policy.sections.map((s) => (
          <section key={s.heading} className="flex flex-col gap-1">
            <h3 className="font-medium">{s.heading}</h3>
            {s.paragraphs.map((p) => (
              <Paragraph key={p} text={p} external={t("credits.external")} />
            ))}
          </section>
        ))}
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
