import { timedMode } from "@reptile/exercise-data";
import { expect, it } from "vitest";
import { readWorkoutCsv } from "@reptile/shared";
import { syncCatalog } from "../../db/catalogSync.ts";
import { listOutbox } from "../../db/outbox.ts";
import { listRows } from "../../db/repository.ts";
import { testContext, addExercise, addWorkout } from "../../db/test/helpers.ts";
import { buildExport, checkedBackupText } from "./exportJson.ts";
import { importCsv, previewCsv } from "./importCsv.ts";

const text = `title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_lbs,reps,distance_miles,duration_seconds,rpe
A,"2 Jan 2024, 09:10","2 Jan 2024, 10:30",Solid,Bench Press (Barbell),0,Steady,0,normal,135,5,,0,8
A,"2 Jan 2024, 09:10","2 Jan 2024, 10:30",Solid,Bench Press (Barbell),0,,1,dropset,125,7,,0,
A,"2 Jan 2024, 09:10","2 Jan 2024, 10:30",Solid,Panca speciale,0,,0,failure,75,10,,0,`;
async function setup() {
  const ctx = await testContext();
  await syncCatalog(ctx);
  const custom = await addExercise(ctx, {
    name: "Special",
    aliases: ["Panca speciale"],
    is_custom: true,
    source: "user",
  });
  const diary = readWorkoutCsv(text);
  if (!diary) throw Error();
  const preview = await previewCsv(ctx, diary);
  const plan = {
    workouts: preview.workouts,
    mapping: preview.matches,
    unit: "lb" as const,
    distanceUnit: "mi" as const,
    timezone: preview.timezone,
  };
  return { ctx, custom, diary, plan };
}
it("matches reordered names and aliases, writes a portable diary and outbox, rechecks duplicates", async () => {
  const { ctx, custom, diary, plan } = await setup();
  expect(plan.mapping.get("Panca speciale")).toBe(custom.id);
  expect(plan.mapping.get("Bench Press (Barbell)")).toBeDefined();
  expect(await importCsv(ctx, plan)).toEqual({ workouts: 1, sets: 3 });
  expect(await importCsv(ctx, plan)).toEqual({ workouts: 0, sets: 0 });
  expect((await previewCsv(ctx, diary)).workouts).toHaveLength(0);
  const file = await buildExport(ctx);
  expect(checkedBackupText(file)).toBeTruthy();
  expect(file.data.workouts).toMatchObject([
    { local_date: "2024-01-02", title: "A", notes: "Solid" },
  ]);
  const group = file.data.workout_exercises[0]?.group_id;
  expect(group).toBeTruthy();
  expect(file.data.workout_exercises[1]?.group_id).toBe(group);
  expect(file.data.workout_exercises).toMatchObject([
    { notes: "Steady", position: 0 },
    { exercise_id: custom.id, position: 1 },
  ]);
  expect(file.data.sets).toMatchObject([
    { weight_unit: "lb", weight_value: 135, reps: 5 },
    { set_type: "drop" },
    { set_type: "failure" },
  ]);
  expect(
    (await listOutbox(ctx.db)).filter((r) => r.table_name === "sets"),
  ).toHaveLength(3);
});
it("checks again for an active workout after preview", async () => {
  const { ctx, plan } = await setup();
  await addWorkout(ctx, { ended_at: null });
  expect(await importCsv(ctx, plan)).toBeNull();
  expect(await listRows(ctx, "sets")).toHaveLength(0);
});
it("rolls back all rows after a failed set insert", async () => {
  const { ctx, plan } = await setup();
  await ctx.db.run(
    "CREATE TRIGGER fail_set BEFORE INSERT ON sets BEGIN SELECT RAISE(ABORT,'aborted'); END",
  );
  await expect(importCsv(ctx, plan)).rejects.toThrow();
  expect(await listRows(ctx, "workouts")).toHaveLength(0);
  expect(await listRows(ctx, "workout_exercises")).toHaveLength(0);
});

it("keeps Strong row units and converts distance with time into metres", async () => {
  const { ctx } = await setup();
  const diary =
    readWorkoutCsv(`Date;Workout Name;Exercise Name;Set Order;Weight;Weight Unit;Reps;RPE;Distance;Distance Unit;Seconds;Notes;Workout Notes;Workout Duration
2025-03-01 09:00;Training;Panca speciale;1;50;kg;5;;;;;;;3600
2025-03-01 09:00;Training;Panca speciale;2;110;lbs;5;;;;;;;3600
2025-03-01 09:00;Training;Cardio;1;;;;;1.5;mi;900;;;3600`);
  if (!diary) throw Error();
  const preview = await previewCsv(ctx, diary);
  const cardio = preview.exercises.find(
    (e) => timedMode(e.id) === "distance_duration",
  );
  if (!cardio) throw Error();
  preview.matches.set("Cardio", cardio.id);
  expect(
    await importCsv(ctx, {
      workouts: preview.workouts,
      mapping: preview.matches,
      unit: "kg",
      distanceUnit: "m",
      timezone: preview.timezone,
    }),
  ).toEqual({ workouts: 1, sets: 3 });
  const sets = await listRows(ctx, "sets");
  expect(sets).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ weight_unit: "kg", weight_value: 50 }),
      expect.objectContaining({ weight_unit: "lb", weight_value: 110 }),
      expect.objectContaining({
        distance_m: 2414,
        duration_sec: 900,
        reps: null,
      }),
    ]),
  );
  expect((await listRows(ctx, "workouts"))[0]?.ended_at).toBe(
    new Date(2025, 2, 1, 10).toISOString(),
  );
});
