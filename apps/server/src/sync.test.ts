import type { Pool } from "pg";
import { pruneSync } from "./syncStore.ts";
import { createHash, randomBytes } from "node:crypto";
import { expect, it } from "vitest";
import { SYNC_LIMIT, type SyncPush } from "@reptile/shared";
import {
  testContext,
  addWorkout,
  addWorkoutExercise,
  addExercise,
  addSet,
} from "../../client/src/db/test/helpers.ts";
import {
  syncDiary,
  syncState,
  type Transport,
} from "../../client/src/sync/diary.ts";
import {
  getRow,
  updateRow,
  softDeleteRow,
} from "../../client/src/db/repository.ts";
import { getSetting, setSetting } from "../../client/src/db/settings.ts";
import { listOutbox } from "../../client/src/db/outbox.ts";
import { withTestDb } from "./testDb.ts";
import { migrate } from "./migrate.ts";
import { createServer } from "./server.ts";

const origin = "https://app.example.test";
const dbTest = it.skipIf(!process.env.TEST_DATABASE_URL);
function integration(
  run: (
    api: Transport,
    other: Transport,
    request: (path: string, body?: object, token?: string) => Promise<number>,
    pool: Pool,
  ) => Promise<void>,
) {
  return withTestDb(async (pool) => {
    await migrate(pool);
    const app = createServer(() => Promise.resolve(), {
      pool,
      origin,
      send: () => Promise.resolve(),
    });
    async function device(email: string) {
      const token = randomBytes(32).toString("base64url");
      await pool.query(
        `WITH u AS (INSERT INTO users(email,password_hash,email_verified_at) VALUES($1,'unused',now()) RETURNING id)
 INSERT INTO auth_sessions(user_id,access_hash,access_expires_at) SELECT id,$2,now()+interval '10 minutes' FROM u`,
        [email, createHash("sha256").update(token).digest("hex")],
      );
      return token;
    }
    const a = await device("a@example.test"),
      b = await device("b@example.test");
    const request = (token: string, path: string, body?: object) =>
      app.inject({
        method: body ? "POST" : "GET",
        url: "/sync/" + path,
        headers: { origin, authorization: "Bearer " + token },
        payload: body,
      });
    const api = (token: string): Transport => ({
      async push(body) {
        const res = await request(token, "push", body);
        expect(res.statusCode).toBe(200);
        return res.json<unknown>();
      },
      async pull(since) {
        const res = await request(token, "pull?since=" + String(since));
        expect(res.statusCode).toBe(200);
        return res.json<unknown>();
      },
    });
    try {
      await run(
        api(a),
        api(b),
        async (path, body, token = a) =>
          (await request(token, path, body)).statusCode,
        pool,
      );
    } finally {
      await app.close();
    }
  });
}

dbTest("requires a bearer, rejects bad cursors and keeps users isolated", () =>
  integration(async (api, other, status) => {
    expect(await status("pull?since=0", undefined, "invalid")).toBe(401);
    expect(await status("push", {}, "invalid")).toBe(401);
    expect(await status("push", {})).toBe(400);
    expect(await status("pull?since=-1")).toBe(400);
    expect(await status("pull?since=1")).toBe(409);
    const a = await testContext();
    await addWorkout(a);
    await syncDiary(a, "a", api);
    expect(await other.pull(0)).toEqual({
      changes: [],
      cursor: 0,
      more: false,
    });
    await expect(syncDiary(a, "b", other)).rejects.toThrow(/owner/);
  }),
);

dbTest(
  "two offline diaries merge across pages, resolve conflicts, and propagate deletes",
  () =>
    integration(async (api) => {
      const a = await testContext(),
        b = await testContext();
      const w = await addWorkout(a);
      for (let i = 0; i < SYNC_LIMIT; i++) await addWorkout(a);
      await a.db.run("DELETE FROM sync_outbox");
      await setSetting(a, "theme", "dark");
      await setSetting(a, "last_backup_at", a.now());
      await addWorkout(b);
      await Promise.all([syncDiary(a, "a", api), syncDiary(b, "a", api)]);
      await syncDiary(b, "a", api);
      expect(await getSetting(b, "theme")).toBe("dark");
      expect(await getSetting(b, "last_backup_at")).toBeNull();
      expect(await b.db.all("SELECT id FROM workouts")).toHaveLength(
        SYNC_LIMIT + 2,
      );
      await updateRow(b, "workouts", w.id, { title: "older offline edit" });
      for (let i = 0; i < 60; i++) b.now();
      await updateRow(a, "workouts", w.id, { title: "recent" });
      await syncDiary(a, "a", api);
      await syncDiary(b, "a", api);
      expect((await getRow(b, "workouts", w.id))?.title).toBe("recent");
      await softDeleteRow(b, "workouts", w.id);
      await syncDiary(b, "a", api);
      await syncDiary(a, "a", api);
      expect(await getRow(a, "workouts", w.id)).toBeNull();
      expect(await listOutbox(a.db)).toEqual([]);
    }),
);

dbTest("a lost response and replay cannot resurrect a superseded edit", () =>
  integration(async (api) => {
    const a = await testContext(),
      b = await testContext();
    const w = await addWorkout(a);
    let lost: SyncPush | undefined;
    await expect(
      syncDiary(a, "a", {
        ...api,
        async push(batch) {
          lost = batch;
          await api.push(batch);
          throw Error("offline");
        },
      }),
    ).rejects.toThrow("offline");
    expect(await listOutbox(a.db)).toHaveLength(1);
    await syncDiary(b, "a", api);
    await updateRow(b, "workouts", w.id, { title: "after" });
    await syncDiary(b, "a", api);
    await syncDiary(a, "a", api);
    expect((await getRow(a, "workouts", w.id))?.title).toBe("after");
    if (!lost) throw Error("missing batch");
    await api.push(lost);
    expect(await api.pull(2)).toEqual({ cursor: 2, changes: [], more: false });
  }),
);

dbTest(
  "a local edit during acknowledgement survives even with a frozen phone clock",
  () =>
    integration(async (api) => {
      const a = await testContext();
      a.now = () => "2035-02-01T12:00:00.000Z";
      await setSetting(a, "theme", "light");
      let count = 0;
      await syncDiary(a, "a", {
        ...api,
        async push(batch) {
          const result = await api.push(batch);
          if (!count++) await setSetting(a, "theme", "dark");
          return result;
        },
      });
      expect(count).toBe(2);
      expect(await getSetting(a, "theme")).toBe("dark");
      expect((await syncState(a.db))?.cursor).toBe(2);
    }),
);

dbTest(
  "expiry strips deleted content and a stale phone rescans without reviving it",
  () =>
    integration(async (api, _other, _status, pool) => {
      const a = await testContext(),
        b = await testContext();
      const w = await addWorkout(a, { notes: "private" });
      await syncDiary(a, "a", api);
      await syncDiary(b, "a", api);
      await softDeleteRow(a, "workouts", w.id);
      await syncDiary(a, "a", api);
      await pruneSync(pool);
      expect(JSON.stringify(await api.pull(0))).toContain("private");
      await pool.query(
        "UPDATE sync_rows SET received_at=now()-interval '91 days'",
      );
      await pruneSync(pool);
      expect(JSON.stringify(await api.pull(0))).not.toContain("private");
      await updateRow(b, "workouts", w.id, { title: "stale edit" });
      const cursors: number[] = [];
      await syncDiary(b, "a", {
        ...api,
        pull(since) {
          cursors.push(since);
          return api.pull(since);
        },
      });
      expect(cursors).toEqual([1, 0]);
      expect(await getRow(b, "workouts", w.id)).toBeNull();
      expect(await listOutbox(b.db)).toEqual([]);
    }),
);

dbTest(
  "a new offline set under a deleted workout follows its parent on both phones",
  () =>
    integration(async (api) => {
      const a = await testContext(),
        b = await testContext();
      const exercise = await addExercise(a, {
        source: "user",
        is_custom: true,
      });
      const workout = await addWorkout(a);
      const item = await addWorkoutExercise(a, workout.id, exercise.id);
      await syncDiary(a, "a", api);
      await syncDiary(b, "a", api);
      const set = await addSet(b, item.id);
      await softDeleteRow(a, "workouts", workout.id);
      await syncDiary(a, "a", api);
      await syncDiary(b, "a", api);
      await syncDiary(a, "a", api);
      for (const device of [a, b]) {
        expect(await getRow(device, "sets", set.id)).toBeNull();
        expect(await listOutbox(device.db)).toEqual([]);
      }
    }),
);
