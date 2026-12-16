import { SEED_EXERCISES } from "@reptile/exercise-data";
import { useTranslation } from "react-i18next";
import { Popup } from "../../components/Popup.tsx";
import { isLanguage } from "../../i18n/language.ts";
import { buildCredits } from "./credits.ts";

/** Image credits, generated from the seed data. */
export function CreditsSheet({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const lang = isLanguage(i18n.language) ? i18n.language : "en";
  const credits = buildCredits(SEED_EXERCISES, lang, t("credits.mapWork"));
  return (
    <Popup label={t("credits.open")} onClose={onClose}>
      <div className="flex flex-col gap-3 p-2">
        <h2 className="text-lg font-semibold">{t("credits.open")}</h2>
        <ul className="flex flex-col gap-3">
          {credits.map((c, i) => (
            // A fixed list: the index is a stable key.
            <li key={i} className="text-sm">
              <span className="block font-medium">{c.work}</span>
              <span className="block text-muted">
                {c.author} · {t("credits.license", { license: c.license })}
              </span>
              <a
                href={c.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="break-all text-accent underline"
              >
                {c.sourceUrl.replace(/^https?:\/\//, "")}{" "}
                <span className="sr-only">{t("credits.external")}</span>
              </a>
            </li>
          ))}
        </ul>
        {/* Placeholder until the exercise images' license is settled. */}
        <p className="text-sm text-muted">{t("about.imagesPending")}</p>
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
