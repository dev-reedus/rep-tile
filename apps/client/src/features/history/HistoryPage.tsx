import { useTranslation } from "react-i18next";
import { EmptyState } from "../../components/EmptyState.tsx";

export function HistoryPage() {
  const { t } = useTranslation();
  return (
    <EmptyState
      title={t("history.empty.title")}
      body={t("history.empty.body")}
    />
  );
}
