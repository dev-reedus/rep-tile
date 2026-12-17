import type { Exercise } from "@reptile/shared";
import { useTranslation } from "react-i18next";
import { useMemo } from "react";
import type { DbContext } from "../../db/context.ts";
import { getSetting, setSetting } from "../../db/settings.ts";
import { withTransaction } from "../../db/transaction.ts";
import { useDbQuery } from "../../db/react/hooks.ts";
import { useQueuedWrite } from "../../db/react/useQueuedWrite.ts";

const views = ["all", "favorites", "recent", "frequent"] as const;
export type View = (typeof views)[number];

async function favorites(ctx: DbContext) {
  const value = await getSetting(ctx, "favorite_exercises");
  return new Set(
    Array.isArray(value)
      ? value.filter((v): v is string => typeof v === "string")
      : [],
  );
}
export function toggleFavorite(ctx: DbContext, id: string) {
  return withTransaction(ctx, async (tx) => {
    const saved = await favorites(tx);
    if (!saved.delete(id)) saved.add(id);
    await setSetting(tx, "favorite_exercises", [...saved]);
  });
}
export async function exerciseUsage(ctx: DbContext) {
  const rows = await ctx.db.all<{ id: string; last: string; total: number }>(`
 SELECT we.exercise_id AS id, MAX(w.started_at) AS last, COUNT(DISTINCT w.id) AS total
 FROM workouts w JOIN workout_exercises we ON we.workout_id=w.id
 JOIN sets s ON s.workout_exercise_id=we.id
 WHERE w.deleted_at IS NULL AND w.ended_at IS NOT NULL AND we.deleted_at IS NULL
 AND s.deleted_at IS NULL AND s.completed_at IS NOT NULL GROUP BY we.exercise_id`);
  return new Map(rows.map((row) => [row.id, row]));
}
export function useShortcuts(data: Exercise[] | undefined, view: View) {
  const queue = useQueuedWrite();
  const saved = useDbQuery(favorites, []).data;
  const history = view === "recent" || view === "frequent";
  const usage = useDbQuery(
    (ctx) => (history ? exerciseUsage(ctx) : Promise.resolve(undefined)),
    [history],
  ).data;
  const pool = useMemo(() => {
    if (view === "all") return data ?? [];
    return (data ?? []).filter((e) =>
      view === "favorites" ? saved?.has(e.id) : usage?.has(e.id),
    );
  }, [data, view, saved, usage]);
  const compare = useMemo(() => {
    if (view !== "recent" && view !== "frequent") return undefined;
    return (a: Exercise, b: Exercise) => {
      const x = usage?.get(a.id),
        y = usage?.get(b.id);
      if (!x || !y) return 0;
      return (
        (view === "frequent" ? y.total - x.total : 0) ||
        y.last.localeCompare(x.last)
      );
    };
  }, [usage, view]);
  return {
    pool,
    compare,
    stars: {
      saved: saved ?? new Set<string>(),
      toggle: (id: string) => {
        queue((ctx) => toggleFavorite(ctx, id));
      },
    },
  };
}
export function ViewSelect({
  view,
  onChange,
}: {
  view: View;
  onChange: (v: View) => void;
}) {
  const { t } = useTranslation();
  return (
    <select
      aria-label={t("shortcuts.view")}
      className="min-h-12 max-w-[42%] rounded-full border border-border bg-surface px-4 text-sm font-medium"
      value={view}
      onChange={(e) => {
        onChange(e.target.value as View);
      }}
    >
      {views.map((v) => (
        <option key={v} value={v}>
          {t(`shortcuts.${v}`)}
        </option>
      ))}
    </select>
  );
}
