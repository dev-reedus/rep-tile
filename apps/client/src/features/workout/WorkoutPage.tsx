import { useTranslation } from "react-i18next";

export function WorkoutPage() {
  const { t } = useTranslation();
  return <h1 className="p-4 text-2xl font-bold">{t("nav.workout")}</h1>;
}
