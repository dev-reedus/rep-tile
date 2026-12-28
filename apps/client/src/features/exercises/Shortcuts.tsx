import { historyExpression, historyBindings } from "../../db/queries.ts";
import { canonicalId, CATALOG_BY_ID } from "@reptile/exercise-data";
import { Select } from "../../components/Select.tsx";
import type { Exercise } from "@reptile/shared";
import { useTranslation } from "react-i18next";
import { useMemo } from "react";
import type { DbContext } from "../../db/context.ts";
import { getSetting, setSetting } from "../../db/settings.ts";
import { withTransaction } from "../../db/transaction.ts";
import { useDbQuery } from "../../db/react/hooks.ts";
import { useQueuedWrite } from "../../db/react/useQueuedWrite.ts";

const views = [
  "all",
  "mine",
  "favorites",
  "recent",
  "frequent",
  "legacy",
] as const;
export type View = (typeof views)[number];
export type Usage = ReadonlyMap<string, { last: string; total: number }>;

/** The message for a view with no exercises at all (search and chips aside). */
export function emptyViewKey(view: Exclude<View, "all">) {
  if (view === "legacy") return "shortcuts.noLegacy" as const;
  if (view === "mine") return "shortcuts.noMine" as const;
  if (view === "favorites") return "shortcuts.noFavorites" as const;
  return "shortcuts.noHistory" as const;
}

async function favorites(ctx: DbContext) {
  const value = await getSetting(ctx, "favorite_exercises");
  return new Set(
    Array.isArray(value)
      ? value.filter((v): v is string => typeof v === "string").map(canonicalId)
      : [],
  );
}
export function toggleFavorite(ctx: DbContext, id: string) {
  return withTransaction(ctx, async (tx) => {
    const saved = await favorites(tx);
    if (!saved.delete(canonicalId(id))) saved.add(canonicalId(id));
    await setSetting(tx, "favorite_exercises", [...saved]);
  });
}
export async function exerciseUsage(ctx: DbContext) {
  const rows = await ctx.db.all<{ id: string; last: string; total: number }>(
    `
 SELECT ${historyExpression} AS id, MAX(w.started_at) AS last, COUNT(DISTINCT w.id) AS total
 FROM workouts w JOIN workout_exercises we ON we.workout_id=w.id
 JOIN sets s ON s.workout_exercise_id=we.id
 WHERE w.deleted_at IS NULL AND w.ended_at IS NOT NULL AND we.deleted_at IS NULL
 AND s.deleted_at IS NULL AND s.completed_at IS NOT NULL GROUP BY 1`,
    historyBindings,
  );
  return new Map(rows.map((row) => [row.id, row]));
}
/** `withUsage` loads the workout counts in every view, not only to sort. */
export function useShortcuts(
  data: Exercise[] | undefined,
  view: View,
  withUsage = false,
) {
  const queue = useQueuedWrite();
  const saved = useDbQuery(favorites, []).data;
  const history = withUsage || view === "recent" || view === "frequent";
  const usage = useDbQuery(
    (ctx) => (history ? exerciseUsage(ctx) : Promise.resolve(undefined)),
    [history],
  ).data;
  const pool = useMemo(() => {
    if (view === "all" || view === "legacy")
      return (data ?? []).filter(
        (e) =>
          (!e.is_custom && !CATALOG_BY_ID.has(e.id)) === (view === "legacy"),
      );
    if (view === "mine") return (data ?? []).filter((e) => e.is_custom);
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
    usage: usage as Usage | undefined,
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
    <Select
      label={t("shortcuts.view")}
      className="min-h-12 min-w-0 rounded-full border border-border bg-surface px-4 text-sm font-medium"
      value={view}
      options={views.map((v) => ({ value: v, label: t(`shortcuts.${v}`) }))}
      onChange={onChange}
    />
  );
}
