import { describe, expect, test } from "vitest";
import { listOutbox } from "./outbox.ts";
import { listRows, updateRow } from "./repository.ts";
import { addExercise, testContext } from "./test/helpers.ts";
import { withTransaction } from "./transaction.ts";

describe("withTransaction", () => {
  test("repository calls compose into one transaction that commits", async () => {
    const ctx = await testContext();
    const result = await withTransaction(ctx, async (tx) => {
      const ex = await addExercise(tx);
      return updateRow(tx, "exercises", ex.id, { name: "Incline Bench" });
    });
    expect((await listRows(ctx, "exercises")).map((e) => e.name)).toEqual([
      "Incline Bench",
    ]);
    expect(await listOutbox(ctx.db)).toHaveLength(1);
    expect(result.name).toBe("Incline Bench");
  });

  test("a throw rolls back every composed write", async () => {
    const ctx = await testContext();
    await expect(
      withTransaction(ctx, async (tx) => {
        await addExercise(tx);
        await addExercise(tx, { name: "Squat" });
        throw new Error("abort");
      }),
    ).rejects.toThrow("abort");
    expect(await listRows(ctx, "exercises")).toEqual([]);
    expect(await listOutbox(ctx.db)).toEqual([]);
  });

  test("keeps the context's clock and id generator", async () => {
    const ctx = await testContext();
    await withTransaction(ctx, async (tx) => {
      expect(tx.now).toBe(ctx.now);
      expect(tx.newId).toBe(ctx.newId);
      await Promise.resolve();
    });
  });
});
