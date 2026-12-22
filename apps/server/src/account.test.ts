import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { CATALOG } from "@reptile/exercise-data";
import { AuthSession, ExportFileSchema, validExport } from "@reptile/shared";
import { complete, issueCode, login } from "./authStore.ts";
import { createServer } from "./server.ts";
import { migrate } from "./migrate.ts";
import { withTestDb } from "./testDb.ts";

it.skipIf(!process.env.TEST_DATABASE_URL)(
  "exports one account and deletes only its data and sessions after password confirmation",
  () =>
    withTestDb(async (pool) => {
      await migrate(pool);
      const email = "one@example.test",
        password = "test passphrase 000",
        origin = "https://app.example.test";
      const app = createServer(() => Promise.resolve(), {
        pool,
        origin,
        send: () => Promise.resolve(),
      });
      async function signup(address: string) {
        const challenge = await issueCode(pool, {
          email: address,
          purpose: "verify",
          language: "en",
        });
        if (!challenge) throw Error("no challenge");
        await complete(pool, {
          purpose: "verify",
          email: address,
          token: challenge.token,
          password,
        });
        return AuthSession.parse(await login(pool, address, password));
      }
      try {
        const first = await signup(email);
        const second = await signup("other@example.test");
        const another = AuthSession.parse(await login(pool, email, password));
        await issueCode(pool, { email, purpose: "reset", language: "en" });
        const request = (
          path: string,
          token = first.accessToken,
          body?: object,
        ) =>
          app.inject({
            method: body ? "POST" : "GET",
            url: path,
            headers: { origin, authorization: "Bearer " + token },
            payload: body,
          });
        const download = "/account/export",
          remove = "/account/delete";
        expect((await request(download, "bad")).statusCode).toBe(401);
        expect((await request(remove, "bad", { password })).statusCode).toBe(
          401,
        );
        const now = "2026-03-01T10:00:00.000Z";
        const base = {
          id: randomUUID(),
          user_id: null,
          created_at: now,
          updated_at: now,
          deleted_at: null,
        };
        const exercise = CATALOG[0];
        if (!exercise) throw Error("empty catalog");
        const rows = [
          {
            table: "workouts",
            row: {
              ...base,
              started_at: now,
              ended_at: now,
              local_date: "2026-03-01",
              timezone: "UTC",
              notes: "visible",
              title: null,
              routine_id: null,
            },
          },
          {
            table: "workout_exercises",
            row: {
              ...base,
              id: randomUUID(),
              workout_id: base.id,
              exercise_id: exercise.id,
              position: 0,
              notes: null,
              group_id: null,
            },
          },
          {
            table: "routines",
            row: {
              ...base,
              id: randomUUID(),
              name: "old",
              position: 0,
              deleted_at: now,
              notes: "deleted secret",
            },
          },
        ];
        const push = () =>
          request("/sync/push", first.accessToken, {
            now,
            since: 0,
            changes: rows.map((r) => ({
              ...r,
              mutation: randomUUID().replaceAll("-", ""),
            })),
          });
        expect((await push()).statusCode).toBe(200);
        const response = await request(download);
        expect(response.statusCode).toBe(200);
        expect(response.headers["content-disposition"]).toContain("attachment");
        expect(response.body).not.toContain("deleted secret");
        const file = ExportFileSchema.parse(response.json<unknown>());
        expect(validExport(file.data)).toBe(true);
        expect(file.data.workouts[0]?.notes).toBe("visible");
        expect(file.data.exercises[0]?.id).toBe(exercise.id);
        expect(
          (await request(download, second.accessToken)).body,
        ).not.toContain("visible");
        expect(
          (await request(remove, first.accessToken, { password: "incorrect" }))
            .statusCode,
        ).toBe(403);
        expect((await request(download)).statusCode).toBe(200);
        // A child arriving before its parent must never produce a broken file.
        expect(
          (
            await request("/sync/push", first.accessToken, {
              now,
              since: 0,
              changes: [
                {
                  table: "plan_routines",
                  mutation: randomUUID().replaceAll("-", ""),
                  row: {
                    ...base,
                    plan_id: randomUUID(),
                    routine_id: randomUUID(),
                    position: 0,
                  },
                },
              ],
            })
          ).statusCode,
        ).toBe(200);
        expect((await request(download)).statusCode).toBe(409);
        const deleted = await request(remove, first.accessToken, { password });
        expect(deleted.statusCode).toBe(204);
        expect(deleted.headers["set-cookie"]).toContain("__Host-reptile=");
        expect(
          (await request("/auth/me", another.accessToken)).statusCode,
        ).toBe(401);
        expect((await push()).statusCode).toBe(401);
        expect((await request("/auth/me", second.accessToken)).statusCode).toBe(
          200,
        );
        for (const table of ["auth_codes", "sync_rows", "sync_receipts"])
          expect((await pool.query("SELECT * FROM " + table)).rows).toEqual([]);
        for (const table of ["users", "auth_sessions", "auth_refresh"])
          expect(
            (await pool.query("SELECT * FROM " + table)).rows,
          ).toHaveLength(1);
      } finally {
        await app.close();
      }
    }),
);
