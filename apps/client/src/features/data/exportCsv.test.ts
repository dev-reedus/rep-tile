import { CATALOG } from "@reptile/exercise-data";
import { describe, expect, it } from "vitest";
import type { DbContext } from "../../db/context.ts";
import { softDeleteRow } from "../../db/repository.ts";
import { syncCatalog } from "../../db/catalogSync.ts";
import {
  addSet,
  addWorkout,
  addWorkoutExercise,
  testContext,
} from "../../db/test/helpers.ts";
import { buildCsv } from "./exportCsv.ts";

const id = (slug: string) => CATALOG.find((e) => e.slug === slug)?.id as string;
const DONE = "2026-12-01T10:30:00.000Z";
const HEADER =
  "date,workout,exercise,set,set_type,weight,unit,reps,rir,workout_note,exercise_note,duration_sec,distance_m";

async function seeded() {
  const ctx = await testContext();
  await syncCatalog(ctx);
  return ctx;
}

async function workout(
  ctx: DbContext,
  day: string,
  sets: Parameters<typeof addSet>[2][],
  opts: {
    slug?: string;
    ended?: boolean;
    title?: string | null;
    notes?: string | null;
  } = {},
) {
  const w = await addWorkout(ctx, {
    started_at: `${day}T10:00:00.000Z`,
    ended_at: opts.ended === false ? null : `${day}T11:00:00.000Z`,
    local_date: day,
    title: opts.title ?? null,
    notes: opts.notes ?? null,
  });
  const we = await addWorkoutExercise(
    ctx,
    w.id,
    id(opts.slug ?? "barbell-bench-press"),
  );
  for (const [i, s] of sets.entries())
    await addSet(ctx, we.id, { position: i, completed_at: DONE, ...s });
  return w;
}

const lines = (csv: string) => csv.replace(/\r\n$/, "").split("\r\n");

describe("CSV export", () => {
  it("one row per done set, oldest first, with the header", async () => {
    const ctx = await seeded();
    await workout(ctx, "2026-12-08", [{ weight_value: 105, reps: 5 }], {
      title: "Push",
    });
    await workout(ctx, "2026-12-01", [
      { weight_value: 100, reps: 5, rir: 2 },
      { weight_value: 100, reps: 5, completed_at: null },
    ]);
    const gone = await workout(ctx, "2026-12-05", [
      { weight_value: 1, reps: 1 },
    ]);
    await softDeleteRow(ctx, "workouts", gone.id);
    await workout(ctx, "2026-12-16", [{ weight_value: 2, reps: 2 }], {
      ended: false,
    });
    const csv = await buildCsv(ctx, "en");
    expect(csv.startsWith("﻿")).toBe(true);
    expect(lines(csv.slice(1))).toEqual([
      HEADER,
      "2026-12-01,,Barbell Bench Press,1,working,100,kg,5,2,,,,",
      "2026-12-08,Push,Barbell Bench Press,1,working,105,kg,5,,,,,",
    ]);
  });

  it("escapes formula prefixes in text and preserves assisted loads", async () => {
    const ctx = await seeded();
    await workout(ctx, "2026-12-01", [{ weight_value: -5, reps: 8 }], {
      slug: "pull-up",
      title: "=1+1",
      notes: "  @SUM(1,2)",
    });
    const csv = await buildCsv(ctx, "en");
    expect(csv).toContain(",'=1+1,");
    expect(csv).toContain(`,"'  @SUM(1,2)",`);
    expect(csv).toContain(",-5,kg,");
  });

  it.each(["\t", "\r", "\n", "＝1", "＋1", "－1", "＠x"])(
    "protects text starting with %j",
    async (title) => {
      const ctx = await seeded();
      await workout(ctx, "2026-12-01", [{ reps: 1 }], { title });
      expect(await buildCsv(ctx, "en")).toContain("'" + title);
    },
  );

  it("warm-ups are marked W", async () => {
    const ctx = await seeded();
    await workout(ctx, "2026-12-01", [
      { set_type: "warmup", weight_value: 60, reps: 8 },
      { weight_value: 100, reps: 5 },
      { weight_value: 100, reps: 5 },
    ]);
    const rows = lines((await buildCsv(ctx, "en")).slice(1)).slice(1);
    expect(rows.map((r) => r.split(",").slice(3, 5).join(","))).toEqual([
      "W,warmup",
      "1,working",
      "2,working",
    ]);
  });

  it("names in the chosen language", async () => {
    const ctx = await seeded();
    await workout(ctx, "2026-12-01", [{ weight_value: 100, reps: 5 }]);
    expect(await buildCsv(ctx, "it")).toContain(
      ",Distensioni su panca piana con bilanciere,",
    );
  });

  it("quotes commas, quotes and new lines", async () => {
    const ctx = await seeded();
    await workout(ctx, "2026-12-01", [{ weight_value: 100, reps: 5 }], {
      notes: 'He said "ok", then\nleft',
    });
    expect(await buildCsv(ctx, "en")).toContain(
      ',"He said ""ok"", then\nleft",',
    );
  });

  it("bodyweight and empty values", async () => {
    const ctx = await seeded();
    await workout(ctx, "2026-12-01", [{ weight_value: null, reps: 8 }], {
      slug: "pull-up",
    });
    const row = lines((await buildCsv(ctx, "en")).slice(1))[1];
    expect(row).toBe("2026-12-01,,Pull Ups,1,working,,kg,8,,,,,");
  });
});
