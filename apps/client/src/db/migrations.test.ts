import { describe, expect, test } from "vitest";
import { createDriver, type SqlDriver } from "./driver.ts";
import { NewerSchemaError } from "./errors.ts";
import { MIGRATIONS, migrate, type Migration } from "./migrations.ts";
import { nodeConnection } from "./test/node-connection.ts";

const fresh = (): SqlDriver => createDriver(nodeConnection());

const tables = async (db: SqlDriver) =>
  (
    await db.all<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
    )
  ).map((r) => r.name);

const version = async (db: SqlDriver) =>
  (await db.all<{ user_version: number }>("PRAGMA user_version"))[0]
    ?.user_version;

const V1 = MIGRATIONS[0] as Migration;

describe("migrate", () => {
  test("a fresh database reaches the latest version with all tables", async () => {
    const db = fresh();
    expect(await migrate(db)).toBe(9);
    expect(await tables(db)).toEqual([
      "device",
      "exercises",
      "plan_routines",
      "plans",
      "purged_rows",
      "routine_exercises",
      "routines",
      "sets",
      "settings",
      "sync_outbox",
      "sync_state",
      "workout_exercises",
      "workouts",
    ]);
  });

  test("upgrading v4 keeps standalone routines and leaves plans empty", async () => {
    const db = fresh();
    await migrate(db, MIGRATIONS.slice(0, 4));
    await db.run(
      "INSERT INTO routines (id,created_at,updated_at,name,position) VALUES ('r','t','t','Push',0)",
    );
    await migrate(db);
    expect(await db.all("SELECT name FROM routines")).toEqual([
      { name: "Push" },
    ]);
    expect(await db.all("SELECT * FROM plans")).toEqual([]);
  });

  test("v7 skips welcome for existing devices, even with no workouts", async () => {
    const db = fresh();
    await migrate(db, MIGRATIONS.slice(0, 6));
    await db.run("INSERT INTO device (id, created_at) VALUES ('old','t')");
    await migrate(db);
    expect(await db.all("SELECT welcome_complete FROM device")).toEqual([
      { welcome_complete: 1 },
    ]);
  });

  test("running again is a no-op", async () => {
    const db = fresh();
    await migrate(db);
    expect(await migrate(db)).toBe(9);
    expect(await version(db)).toBe(9);
  });

  test("v2 adds an empty workout title to existing workouts", async () => {
    const db = fresh();
    await migrate(db, [V1]);
    await db.run(
      `INSERT INTO workouts (id, created_at, updated_at, deleted_at, user_id, started_at,
         ended_at, local_date, timezone, routine_id, notes)
       VALUES ('w1', 't', 't', NULL, NULL, 't', 't', '2026-12-15', 'Europe/Rome', NULL, NULL)`,
    );
    expect(await migrate(db)).toBe(9);
    expect(await db.all("SELECT id, title FROM workouts")).toEqual([
      { id: "w1", title: null },
    ]);
    await db.run("UPDATE workouts SET title = 'Push' WHERE id = 'w1'");
    expect(await db.all("SELECT title FROM workouts")).toEqual([
      { title: "Push" },
    ]);
  });

  test("v3 adds an empty bar to existing exercises", async () => {
    const db = fresh();
    await migrate(db, [V1, MIGRATIONS[1] as Migration]);
    await db.run(
      `INSERT INTO exercises (id, created_at, updated_at, deleted_at, user_id, name, aliases,
         equipment, primary_muscles, secondary_muscles, is_custom, default_rest_sec,
         unit_override, image_key, source)
       VALUES ('e1', 't', 't', NULL, NULL, 'Bench', '[]', 'barbell', '[]', '[]', 0, 120,
         NULL, NULL, 'seed')`,
    );
    expect(await migrate(db)).toBe(9);
    expect(
      await db.all("SELECT bar_weight_value, bar_weight_unit FROM exercises"),
    ).toEqual([{ bar_weight_value: null, bar_weight_unit: null }]);
  });

  test("upgrading keeps existing data", async () => {
    const db = fresh();
    await migrate(db, [V1]);
    await db.run(
      `INSERT INTO exercises (id, created_at, updated_at, deleted_at, user_id, name, aliases,
         equipment, primary_muscles, secondary_muscles, is_custom, default_rest_sec,
         unit_override, image_key, source)
       VALUES ('e1', 't', 't', NULL, NULL, 'Bench', '[]', 'barbell', '[]', '[]', 0, 180,
         NULL, NULL, 'seed')`,
    );
    const v2: Migration = {
      version: 2,
      statements: ["ALTER TABLE exercises ADD COLUMN x TEXT"],
    };
    expect(await migrate(db, [V1, v2])).toBe(2);
    expect(await db.all("SELECT id, name, x FROM exercises")).toEqual([
      { id: "e1", name: "Bench", x: null },
    ]);
  });

  test("a failing migration rolls back completely", async () => {
    const db = fresh();
    await migrate(db, [V1]);
    const bad: Migration = {
      version: 2,
      statements: ["CREATE TABLE good (id TEXT)", "THIS IS NOT SQL"],
    };
    await expect(migrate(db, [V1, bad])).rejects.toThrow();
    expect(await version(db)).toBe(1);
    expect(await tables(db)).not.toContain("good");
  });

  test("versions with a gap are rejected", async () => {
    const db = fresh();
    const v3: Migration = { version: 3, statements: [] };
    await expect(migrate(db, [V1, v3])).rejects.toThrow(/version/i);
    expect(await version(db)).toBe(0);
  });

  test("concurrent migrate calls on one connection both succeed", async () => {
    const db = fresh();
    expect(await Promise.all([migrate(db), migrate(db)])).toEqual([9, 9]);
    expect(await version(db)).toBe(9);
  });

  test("a database newer than the known migrations is refused", async () => {
    const db = fresh();
    await db.run(`PRAGMA user_version = ${String(MIGRATIONS.length + 1)}`);
    await expect(migrate(db)).rejects.toThrow(/newer/i);
    await expect(migrate(db)).rejects.toBeInstanceOf(NewerSchemaError);
  });

  test("every foreign-key column is indexed", async () => {
    const db = fresh();
    await migrate(db);
    const indexes = await db.all<{ tbl_name: string; sql: string }>(
      "SELECT tbl_name, sql FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL",
    );
    const has = (table: string, column: string) =>
      indexes.some(
        (i) => i.tbl_name === table && i.sql.includes(`(${column})`),
      );
    expect(has("plan_routines", "plan_id")).toBe(true);
    expect(has("plan_routines", "routine_id")).toBe(true);
    expect(has("workouts", "routine_id")).toBe(true);
    expect(has("routine_exercises", "routine_id")).toBe(true);
    expect(has("routine_exercises", "exercise_id")).toBe(true);
    expect(has("workout_exercises", "workout_id")).toBe(true);
    expect(has("workout_exercises", "exercise_id")).toBe(true);
    expect(has("sets", "workout_exercise_id")).toBe(true);
  });
});

test("v8 assigns distinct retry identities to pending v7 edits", async () => {
  const db = fresh();
  await migrate(db, MIGRATIONS.slice(0, 7));
  await db.run(
    "INSERT INTO sync_outbox VALUES ('plans','a','delete','t'),('plans','b','upsert','t')",
  );
  await migrate(db);
  expect(
    await db.all("SELECT count(DISTINCT mutation) AS edits FROM sync_outbox"),
  ).toEqual([{ edits: 2 }]);
  expect(await db.all("SELECT * FROM sync_state")).toEqual([]);
});

test("v9 keeps routine targets and leaves existing exercises on manual progression", async () => {
  const db = fresh();
  await migrate(db, MIGRATIONS.slice(0, 8));
  await db.run(
    `INSERT INTO routine_exercises (id,created_at,updated_at,routine_id,exercise_id,position,target_sets,target_reps_min,target_reps_max,rest_sec) VALUES ('row','t','t','r','e',0,3,6,8,90)`,
  );
  await migrate(db);
  expect(
    await db.all(
      "SELECT target_sets,target_reps_min,target_reps_max,progression_step FROM routine_exercises",
    ),
  ).toEqual([
    {
      target_sets: 3,
      target_reps_min: 6,
      target_reps_max: 8,
      progression_step: null,
    },
  ]);
});
