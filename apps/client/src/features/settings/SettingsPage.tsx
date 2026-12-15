import { useTranslation } from "react-i18next";

export function SettingsPage() {
  const { t } = useTranslation();
  return <h1 className="p-4 text-2xl font-bold">{t("nav.settings")}</h1>;
}
