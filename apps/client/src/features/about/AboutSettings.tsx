import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CreditsSheet } from "./CreditsSheet.tsx";
import { LicensesSheet } from "./LicensesSheet.tsx";
import { PrivacySheet } from "./PrivacySheet.tsx";

type Sheet = "credits" | "licenses" | "privacy";

const row = "setting-row min-h-12 w-full px-3 text-left font-medium";

/** Settings → About: image credits, open-source licenses, privacy policy. */
export function AboutSettings() {
  const { t } = useTranslation();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const close = () => {
    setSheet(null);
  };
  return (
    <fieldset className="card p-2">
      <legend className="px-3 pt-2 text-sm font-bold text-accent">
        {t("about.title")}
      </legend>
      <button
        type="button"
        onClick={() => {
          setSheet("credits");
        }}
        className={row}
      >
        {t("credits.open")}
      </button>
      <button
        type="button"
        onClick={() => {
          setSheet("licenses");
        }}
        className={row}
      >
        {t("about.licenses")}
      </button>
      <button
        type="button"
        onClick={() => {
          setSheet("privacy");
        }}
        className={row}
      >
        {t("about.privacy")}
      </button>
      {sheet === "credits" && <CreditsSheet onClose={close} />}
      {sheet === "licenses" && <LicensesSheet onClose={close} />}
      {sheet === "privacy" && <PrivacySheet onClose={close} />}
    </fieldset>
  );
}
