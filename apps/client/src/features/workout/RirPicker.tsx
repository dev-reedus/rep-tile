import { useTranslation } from "react-i18next";
import { Popup } from "../../components/Popup.tsx";

const VALUES = [null, 0, 1, 2, 3, 4, 5] as const;

/** Reps in reserve: not set or 0–5. */
export function RirPicker({
  value,
  onPick,
  onClose,
}: {
  value: number | null;
  onPick: (value: number | null) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Popup label={t("log.rir")} onClose={onClose}>
      <div
        role="radiogroup"
        aria-label={t("log.rir")}
        className="grid grid-cols-4 gap-2 p-2"
      >
        {VALUES.map((v) => (
          <button
            key={String(v)}
            type="button"
            role="radio"
            aria-checked={value === v}
            onClick={() => {
              onClose();
              onPick(v);
            }}
            className={`min-h-11 rounded-xl border ${
              value === v ? "border-accent bg-accent text-bg" : "border-border"
            } ${v === null ? "col-span-4" : ""}`}
          >
            {v === null ? t("log.rirClear") : String(v)}
          </button>
        ))}
      </div>
    </Popup>
  );
}
