import { useState } from "react";
import { useTranslation } from "react-i18next";
import { EmptyState } from "../../components/EmptyState.tsx";
import { HistoryRow } from "./HistoryRow.tsx";
import { useHistoryList } from "./useHistoryList.ts";

export function HistoryPage() {
  const { t } = useTranslation();
  const { data, showMore } = useHistoryList();
  // One "now" per visit keeps Today/Yesterday labels stable while scrolling.
  const [now] = useState(() => new Date());

  if (data === undefined) return null;
  if (data.rows.length === 0) {
    return (
      <EmptyState
        title={t("history.empty.title")}
        body={t("history.empty.body")}
      />
    );
  }
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-3 p-4">
      <h1 className="text-2xl font-bold">{t("nav.history")}</h1>
      <ol aria-label={t("history.listLabel")} className="flex flex-col gap-2">
        {data.rows.map((row) => (
          <li key={row.workout.id}>
            <HistoryRow row={row} unit={data.unit} now={now} />
          </li>
        ))}
      </ol>
      {data.hasMore && (
        <button
          type="button"
          onClick={showMore}
          className="min-h-11 rounded-xl border border-border font-medium text-accent"
        >
          {t("history.showMore")}
        </button>
      )}
    </div>
  );
}
