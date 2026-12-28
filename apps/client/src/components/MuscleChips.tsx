import type { Exercise } from "@reptile/shared";
import { Fragment } from "react";
import { useTranslation } from "react-i18next";

/**
 * The muscles an exercise works, primary ones first: bright chips for primary
 * and dim ones for secondary, as on the muscle map. Screen readers hear which
 * is which.
 */
export function MuscleChips({
  exercise,
  className = "",
}: {
  exercise: Pick<Exercise, "primary_muscles" | "secondary_muscles">;
  className?: string;
}) {
  const { t } = useTranslation();
  const groups = [
    {
      label: t("exercises.primary"),
      muscles: exercise.primary_muscles,
      color: "bg-accent text-on-accent",
    },
    {
      label: t("exercises.secondary"),
      muscles: exercise.secondary_muscles,
      color: "bg-tonal text-on-tonal",
    },
  ];
  return (
    <span className={`flex flex-wrap gap-1 text-xs font-medium ${className}`}>
      {groups.map(
        ({ label, muscles, color }) =>
          muscles.length > 0 && (
            <Fragment key={label}>
              <span className="sr-only">{label} </span>
              {muscles.map((m, i) => (
                <span key={m} className={`rounded-full px-2 py-0.5 ${color}`}>
                  {t(`muscles.${m}`)}
                  <span className="sr-only">
                    {i < muscles.length - 1 ? ", " : ". "}
                  </span>
                </span>
              ))}
            </Fragment>
          ),
      )}
    </span>
  );
}
