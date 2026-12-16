import { useTranslation } from "react-i18next";

/** Placeholder gecko silhouette; replaced by real art in the visual pass. */
export function Gecko({
  className = "h-24 w-24",
  decorative = false,
}: {
  className?: string;
  /** Hidden from screen readers where the text beside it says it all. */
  decorative?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <svg
      {...(decorative
        ? { "aria-hidden": true }
        : { role: "img", "aria-label": t("gecko.label") })}
      viewBox="0 0 64 64"
      className={`${className} text-accent`}
      fill="currentColor"
    >
      <ellipse cx="32" cy="14" rx="9" ry="8" />
      <ellipse cx="32" cy="34" rx="8" ry="13" />
      <path d="M32 46 C 30 54, 38 60, 46 58 C 40 56, 36 52, 35 46 Z" />
      <path d="M25 26 L 14 20 L 12 23 L 24 30 Z" />
      <path d="M39 26 L 50 20 L 52 23 L 40 30 Z" />
      <path d="M26 42 L 16 50 L 18 52 L 28 45 Z" />
      <path d="M38 42 L 48 50 L 46 52 L 36 45 Z" />
      <rect x="6" y="17" width="10" height="4" rx="2" />
      <rect x="48" y="17" width="10" height="4" rx="2" />
    </svg>
  );
}
