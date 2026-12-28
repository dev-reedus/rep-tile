import type { DbContext } from "../../db/context.ts";
import { withTransaction } from "../../db/transaction.ts";
import { decodeRows } from "../../db/codec.ts";
import { getWorkoutsDetail } from "../../db/queries.ts";
import { listRows } from "../../db/repository.ts";
import { TABLES } from "../../db/tables.ts";
import type { Language } from "../../i18n/language.ts";
import { exerciseDisplayName } from "../exercises/names.ts";
import { setLabels } from "../workout/setLabels.ts";

/** Byte order mark: lets spreadsheets read the file as UTF-8. */
const BOM = String.fromCharCode(0xfeff);

// Column names are a file format, not copy: always English.
const HEADER = [
  "date",
  "workout",
  "exercise",
  "set",
  "set_type",
  "weight",
  "unit",
  "reps",
  "rir",
  "workout_note",
  "exercise_note",
  "duration_sec",
  "distance_m",
];

/** RFC 4180: quote fields with a comma, quote or line break; double quotes. */
function field(value: string | number | null): string {
  // Treat user text as literal in spreadsheets. Assisted loads stay numeric.
  if (typeof value === "string" && /^\s*[=+@＝＋＠－\t\r\n-]/u.test(value))
    value = "'" + value;
  const text = value === null ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * The training log as CSV: one row per done set of every finished, live
 * workout, oldest first. UTF-8 with a BOM so spreadsheets read accents.
 */
export async function buildCsv(
  ctx: DbContext,
  lang: Language,
): Promise<string> {
  return withTransaction(ctx, (tx) => snapshot(tx, lang));
}

async function snapshot(ctx: DbContext, lang: Language): Promise<string> {
  const workouts = decodeRows(
    TABLES.workouts,
    await ctx.db.all(
      `SELECT * FROM workouts WHERE ended_at IS NOT NULL AND deleted_at IS NULL
       ORDER BY local_date, started_at, id`,
    ),
    ctx.onInvalidRow,
  ) as { id: string }[];
  const details = await getWorkoutsDetail(
    ctx,
    workouts.map((w) => w.id),
  );
  // Deleted exercises keep their names in old workouts.
  const names = new Map(
    (await listRows(ctx, "exercises", { includeDeleted: true })).map((e) => [
      e.id,
      exerciseDisplayName(e, lang),
    ]),
  );

  const rows: string[] = [HEADER.join(",")];
  for (const { workout, exercises } of details) {
    for (const { workoutExercise, sets } of exercises) {
      const done = sets.filter((s) => s.completed_at !== null);
      const labels = setLabels(done);
      for (const [i, s] of done.entries()) {
        rows.push(
          [
            workout.local_date,
            workout.title,
            names.get(workoutExercise.exercise_id) ?? "",
            labels[i] ?? "",
            s.set_type,
            s.weight_value,
            s.duration_sec == null || s.weight_value != null
              ? s.weight_unit
              : null,
            s.reps,
            s.rir,
            workout.notes,
            workoutExercise.notes,
            s.duration_sec ?? null,
            s.distance_m ?? null,
          ]
            .map(field)
            .join(","),
        );
      }
    }
  }
  return `${BOM}${rows.join("\r\n")}\r\n`;
}
