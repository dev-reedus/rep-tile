import { useTranslation } from "react-i18next";

export type GeckoPose =
  "plates" | "lift" | "journal" | "search" | "progress" | "welcome";

export function Gecko({
  pose = "plates",
  className = "size-28",
  decorative = false,
}: {
  pose?: GeckoPose;
  className?: string;
  decorative?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <img
      src={`/geckos/${pose}.png`}
      alt={decorative ? "" : t("gecko.label")}
      className={`${className} shrink-0 object-contain`}
    />
  );
}
