import { useTranslation } from "react-i18next";
import { EmptyState } from "../../components/EmptyState.tsx";

export function ExercisesPage() {
  const { t } = useTranslation();
  return (
    <EmptyState
      title={t("exercises.empty.title")}
      body={t("exercises.empty.body")}
    />
  );
}
