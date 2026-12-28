import { useTranslation } from "react-i18next";
import { Popup } from "../../components/Popup.tsx";
import { buildCredits } from "./credits.ts";

/** Credits for the logo, bundled images, animations, exercise data and muscle map. */
export function CreditsSheet({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const credits = buildCredits({
    map: t("credits.mapWork"),
    media: t("credits.mediaWork"),
    data: t("credits.dataWork"),
    adapted: t("credits.adaptedWork"),
    permission: t("credits.permission"),
    logo: t("credits.logoWork"),
  });
  return (
    <Popup size="document" label={t("credits.open")} onClose={onClose}>
      <div className="flex flex-col gap-3 p-2 sm:gap-5">
        <h2 className="text-lg font-semibold sm:text-xl">
          {t("credits.open")}
        </h2>
        <ul className="flex flex-col gap-3">
          {credits.map((c, i) => (
            // A fixed list: the index is a stable key.
            <li key={i} className="text-sm sm:text-base sm:leading-relaxed">
              <span className="block font-medium">{c.work}</span>
              <span className="block text-muted">
                {c.license === undefined
                  ? c.author
                  : `${c.author} · ${t("credits.license", { license: c.license })}`}
              </span>
              {c.notice !== undefined && (
                <span className="mt-1 block text-muted">{c.notice}</span>
              )}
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
