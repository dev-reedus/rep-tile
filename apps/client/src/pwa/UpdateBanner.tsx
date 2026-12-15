import { useTranslation } from "react-i18next";

/** Small prompt shown when a new version is ready. Never reloads by itself. */
export function UpdateBanner({
  needRefresh,
  onReload,
}: {
  needRefresh: boolean;
  onReload: () => void;
}) {
  const { t } = useTranslation();
  if (!needRefresh) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-50 mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-border bg-surface p-3 shadow-lg"
    >
      <span className="flex-1">{t("pwa.updateReady")}</span>
      <button
        type="button"
        onClick={onReload}
        className="min-h-11 rounded-xl bg-accent px-4 font-semibold text-bg"
      >
        {t("pwa.reload")}
      </button>
    </div>
  );
}
