import type { ExportData } from "@reptile/shared";
export {
  FORMAT_VERSION,
  EXPORT_TABLES,
  LOCAL_SETTINGS,
  ExportFileSchema,
  type ExportData,
  type ExportFile,
} from "@reptile/shared";
export type ContentCounts = {
  workouts: number;
  plans: number;
  routines: number;
  customExercises: number;
};

/** What a file (or the phone) holds, live rows only. */
export function contentCounts(data: ExportData): ContentCounts {
  const live = <T extends { deleted_at: string | null }>(rows: T[]) =>
    rows.filter((r) => r.deleted_at === null);
  return {
    workouts: live(data.workouts).length,
    plans: live(data.plans).length,
    routines: live(data.routines).length,
    customExercises: live(data.exercises).filter((e) => e.is_custom).length,
  };
}

/** reptile-2026-12-16.json / reptile-sets-2026-12-16.csv, by the local date. */
export function exportFileName(kind: "json" | "csv", now: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  const day = `${String(now.getFullYear())}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
  return kind === "json" ? `reptile-${day}.json` : `reptile-sets-${day}.csv`;
}
