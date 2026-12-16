import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CreditsSheet } from "./CreditsSheet.tsx";
import { LicensesSheet } from "./LicensesSheet.tsx";

type Sheet = "credits" | "licenses";

const row = "min-h-11 w-full rounded-xl px-3 text-left font-medium";

/** Settings → About: image credits and open-source licenses. */
export function AboutSettings() {
  const { t } = useTranslation();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const close = () => {
    setSheet(null);
  };
  return (
    <fieldset className="rounded-2xl bg-surface p-2">
      <legend className="px-3 pt-2 text-sm font-semibold text-muted">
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
      {sheet === "credits" && <CreditsSheet onClose={close} />}
      {sheet === "licenses" && <LicensesSheet onClose={close} />}
    </fieldset>
  );
}
