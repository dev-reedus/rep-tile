import { expect, it, vi } from "vitest";
import type { SyncPush } from "@reptile/shared";
import { addWorkout, testContext } from "../db/test/helpers.ts";
import { getRow, updateRow } from "../db/repository.ts";
import { listOutbox } from "../db/outbox.ts";
import { syncDiary, syncState, ActiveWorkout } from "./diary.ts";

const accept = (batch: SyncPush) =>
  Promise.resolve({
    accepted: batch.changes.map((c) => c.mutation),
    conflicts: [],
  });
const empty = (cursor: number) =>
  Promise.resolve({ cursor, more: false, changes: [] });
it("waits for the workout to finish and retains edits across a failed push", async () => {
  const ctx = await testContext();
  const w = await addWorkout(ctx, { ended_at: null });
  const api = { push: vi.fn(accept), pull: vi.fn(empty) };
  await expect(syncDiary(ctx, "a", api)).rejects.toBeInstanceOf(ActiveWorkout);
  expect(api.push).not.toHaveBeenCalled();
  expect(api.pull).not.toHaveBeenCalled();
  await updateRow(ctx, "workouts", w.id, { ended_at: "2026-01-10T12:00:00Z" });
  api.push.mockRejectedValueOnce(Error("offline"));
  await expect(syncDiary(ctx, "a", api)).rejects.toThrow("offline");
  expect(await listOutbox(ctx.db)).toHaveLength(1);
  await syncDiary(ctx, "a", api, false);
  expect(await listOutbox(ctx.db)).toHaveLength(0);
  expect(api.push.mock.calls[0]?.[0].changes).toEqual(
    api.push.mock.calls[1]?.[0].changes,
  );
});
it("retries a pull when the local diary changes in flight", async () => {
  const ctx = await testContext();
  const w = await addWorkout(ctx);
  const push = vi.fn(accept);
  let calls = 0;
  await syncDiary(ctx, "a", {
    push,
    async pull() {
      if (!calls++) {
        await updateRow(ctx, "workouts", w.id, { notes: "edited" });
        return {
          cursor: 1,
          more: false,
          changes: [{ table: "workouts", row: w }],
        };
      }
      return empty(2);
    },
  });
  expect((await getRow(ctx, "workouts", w.id))?.notes).toBe("edited");
  expect(push).toHaveBeenCalledTimes(2);
  expect((await syncState(ctx.db))?.cursor).toBe(2);
});
it("commits a page and its cursor together and resumes on retry", async () => {
  const ctx = await testContext();
  const w = await addWorkout(await testContext());
  const api = {
    push: accept,
    pull: (since: number) =>
      since
        ? Promise.reject(Error("offline"))
        : Promise.resolve({
            cursor: 5,
            more: true,
            changes: [{ table: "workouts", row: w }],
          }),
  };
  await expect(syncDiary(ctx, "a", api)).rejects.toThrow("offline");
  expect(await getRow(ctx, "workouts", w.id)).toMatchObject({ id: w.id });
  expect(await listOutbox(ctx.db)).toEqual([]);
  expect(await syncState(ctx.db)).toMatchObject({
    cursor: 5,
    last_sync_at: null,
  });
  const pull = vi.fn(empty);
  await syncDiary(ctx, "a", { ...api, pull });
  expect(pull).toHaveBeenCalledWith(5);
});
