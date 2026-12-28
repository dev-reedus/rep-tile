import { exerciseFamily } from "@reptile/exercise-data";
import type { Exercise } from "@reptile/shared";
import { useMemo, useState, type ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import { ExerciseList } from "./ExerciseList.tsx";

// Mount only the expanded list. Reuse normal picker rows, including the
// existing selection order, stars, How To and virtual scrolling.
export function FamilyList(props: ComponentProps<typeof ExerciseList>) {
  const { lang, exercises } = props;
  const { t } = useTranslation();
  const [open, setOpen] = useState<string | null>(null);
  const groups = useMemo(() => {
    const buckets = new Map<string, Exercise[]>();
    for (const e of exercises) {
      const name = exerciseFamily(e.id)?.[lang] ?? "";
      const bucket = buckets.get(name) ?? [];
      bucket.push(e);
      buckets.set(name, bucket);
    }
    return [...buckets].sort(([a], [b]) =>
      !a ? 1 : !b ? -1 : a.localeCompare(b, lang),
    );
  }, [exercises, lang]);
  return (
    <>
      {groups.map(([name, items]) => {
        const expanded = open === name;
        const label = name || t("media.otherExercises");
        return (
          <div key={name}>
            <button
              type="button"
              className="flex min-h-12 w-full items-center gap-2 border-t border-border px-4 py-2 text-left font-semibold"
              aria-expanded={expanded}
              onClick={(event) => {
                const button = event.currentTarget;
                setOpen(expanded ? null : name);
                if (!expanded)
                  requestAnimationFrame(() => {
                    button.scrollIntoView({ block: "nearest" });
                  });
              }}
            >
              <span aria-hidden="true" className="text-accent">
                {expanded ? "−" : "+"}
              </span>
              <span className="min-w-0 flex-1">{label}</span>
              <span className="text-sm font-normal text-muted">
                {items.length}
              </span>
            </button>
            {expanded && (
              <ExerciseList {...props} exercises={items} label={label} />
            )}
          </div>
        );
      })}
    </>
  );
}
