import { useTranslation } from "react-i18next";

export function UndoToast({
  message,
  onUndo,
}: {
  message: string;
  onUndo: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div
      role="status"
      className="pointer-events-auto mx-3 mb-2 flex items-center gap-3 rounded-xl bg-text px-4 py-1 text-bg shadow-lg"
    >
      <span className="flex-1">{message}</span>
      <button
        type="button"
        onClick={onUndo}
        className="min-h-11 px-2 font-semibold"
      >
        {t("log.undo")}
      </button>
    </div>
  );
}
