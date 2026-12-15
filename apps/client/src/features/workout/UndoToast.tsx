import { useTranslation } from "react-i18next";

/**
 * The live region stays mounted so screen readers announce each new
 * message; only its content changes.
 */
export function UndoToast({
  offer,
  label,
  onUndo,
  onPause,
  onResume,
}: {
  offer: { key: number; message: string } | null;
  /** The live region's name; defaults to "Undo messages". */
  label?: string;
  onUndo: () => void;
  onPause: () => void;
  onResume: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div
      role="status"
      aria-label={label ?? t("log.undoRegion")}
      className="pointer-events-none"
    >
      {offer !== null && (
        <div
          key={offer.key}
          onMouseEnter={onPause}
          onMouseLeave={onResume}
          className="pointer-events-auto mx-3 mb-2 flex items-center gap-3 rounded-xl bg-text px-4 py-1 text-bg shadow-lg"
        >
          <span className="flex-1">{offer.message}</span>
          <button
            type="button"
            onClick={onUndo}
            onFocus={onPause}
            onBlur={onResume}
            className="min-h-11 px-2 font-semibold"
          >
            {t("log.undo")}
          </button>
        </div>
      )}
    </div>
  );
}
