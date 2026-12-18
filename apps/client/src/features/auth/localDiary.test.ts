import { expect, it } from "vitest";
import { addWorkout, testContext } from "../../db/test/helpers.ts";
import { setSetting } from "../../db/settings.ts";
import { syncState } from "../../sync/diary.ts";
import { finishAccountExit } from "./localDiary.ts";
async function fixture() {
  const ctx = await testContext();
  await ctx.db.run(
    "INSERT INTO sync_state(id,owner,cursor,enabled) VALUES(1,'one',20,0)",
  );
  await ctx.db.run(
    "INSERT INTO device(id,created_at,welcome_complete) VALUES('old','t',1)",
  );
  await addWorkout(ctx);
  await setSetting(ctx, "theme", "dark");
  return ctx;
}
it("keeps the owner on logout and detaches only the deleted account", async () => {
  const ctx = await fixture();
  await finishAccountExit(ctx, "one", "logout", false);
  expect((await syncState(ctx.db))?.owner).toBe("one");
  await finishAccountExit(ctx, "two", "delete", false);
  expect((await syncState(ctx.db))?.owner).toBe("one");
  await finishAccountExit(ctx, "one", "delete", false);
  expect(await syncState(ctx.db)).toBeUndefined();
  expect(await ctx.db.all("SELECT * FROM workouts")).toHaveLength(1);
  expect(await ctx.db.all("SELECT * FROM sync_outbox")).toHaveLength(2);
});
it("checks ownership before wiping and resets local data without queuing cloud deletes", async () => {
  const ctx = await fixture();
  await expect(finishAccountExit(ctx, "two", "logout", true)).rejects.toThrow();
  expect(await ctx.db.all("SELECT * FROM workouts")).toHaveLength(1);
  await finishAccountExit(ctx, "one", "logout", true);
  for (const table of [
    "settings",
    "workouts",
    "sync_outbox",
    "sync_state",
    "device",
  ])
    expect(await ctx.db.all("SELECT * FROM " + table)).toEqual([]);
});

it("rolls back the entire local reset if a later table cannot be cleared", async () => {
  const ctx = await fixture();
  await ctx.db.run(
    "CREATE TRIGGER stop_reset BEFORE DELETE ON settings BEGIN SELECT RAISE(ABORT,'reset failed'); END",
  );
  await expect(finishAccountExit(ctx, "one", "delete", true)).rejects.toThrow(
    "reset failed",
  );
  expect(await ctx.db.all("SELECT * FROM workouts")).toHaveLength(1);
  expect((await syncState(ctx.db))?.owner).toBe("one");
});
