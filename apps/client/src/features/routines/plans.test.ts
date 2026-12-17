import { describe, expect, it } from "vitest";
import { testContext } from "../../db/test/helpers.ts";
import {
  getRow,
  listRows,
  restoreRow,
  softDeleteRow,
} from "../../db/repository.ts";
import { previewPurge, purgeDeleted } from "../../db/purge.ts";
import { buildExport } from "../data/exportJson.ts";
import { importExport, readExport } from "../data/importJson.ts";
import { createRoutine, deleteRoutine, restoreRoutine } from "./actions.ts";
import { savePlan, listPlans } from "./plans.ts";

describe("custom plans", () => {
  it("links routines in order, permits repeats, and keeps shared routines after deletion", async () => {
    const ctx = await testContext();
    const a = await createRoutine(ctx, "Upper");
    const plan = await savePlan(ctx, null, " A/B ", [
      { routineId: a.id },
      { name: "Lower" },
      { routineId: a.id },
    ]);
    const b = (await listRows(ctx, "routines"))[1];
    if (!b) throw Error("Missing lower routine");
    expect(await listPlans(ctx)).toEqual([
      { id: plan.id, name: "A/B", routineIds: [a.id, b.id, a.id] },
    ]);
    await savePlan(ctx, plan.id, "Reverse", [
      { routineId: b.id },
      { routineId: a.id },
    ]);
    const other = await savePlan(ctx, null, "Short", [{ routineId: a.id }]);
    await softDeleteRow(ctx, "plans", plan.id);
    expect(await listPlans(ctx)).toEqual([
      { id: other.id, name: "Short", routineIds: [a.id] },
    ]);
    expect(await getRow(ctx, "routines", b.id)).toEqual(b);
    await restoreRow(ctx, "plans", plan.id);
    expect((await listPlans(ctx))[0]).toEqual({
      id: plan.id,
      name: "Reverse",
      routineIds: [b.id, a.id],
    });
    await deleteRoutine(ctx, a.id);
    expect((await listPlans(ctx)).map((p) => p.routineIds)).toEqual([
      [b.id],
      [],
    ]);
    await restoreRoutine(ctx, a.id);
    expect((await listPlans(ctx)).map((p) => p.routineIds)).toEqual([
      [b.id, a.id],
      [a.id],
    ]);
  });
  it("rolls back a new routine if another entry is invalid", async () => {
    const ctx = await testContext();
    await expect(
      savePlan(ctx, null, "Bad", [
        { name: "Push" },
        { routineId: ctx.newId() },
      ]),
    ).rejects.toThrow();
    expect(await listRows(ctx, "routines")).toEqual([]);
    expect(await listPlans(ctx)).toEqual([]);
  });
  it("round-trips plans, handles old files and clears only deleted details", async () => {
    const ctx = await testContext();
    const plan = await savePlan(ctx, null, "My week", [
      { name: "Push" },
      { name: "Pull" },
    ]);
    const backup = await buildExport(ctx);
    const read = readExport(JSON.stringify(backup));
    if (!read.ok) throw Error(read.error);
    const phone = await testContext();
    for (const mode of ["merge", "merge", "replace"] as const) {
      expect(await importExport(phone, read.file, mode)).toMatchObject({
        ok: true,
        counts: { plans: 1, routines: 2 },
      });
      expect(await listPlans(phone)).toEqual(await listPlans(ctx));
    }
    const legacy = readExport(
      JSON.stringify({
        ...backup,
        format_version: 1,
        schema_version: 4,
        data: { ...backup.data, plans: undefined, plan_routines: undefined },
      }),
    );
    if (!legacy.ok) throw Error(legacy.error);
    expect(legacy.file.data.plans).toEqual([]);
    await importExport(phone, legacy.file, "merge");
    expect(await listPlans(phone)).toHaveLength(1);
    await importExport(phone, legacy.file, "replace");
    expect(await listPlans(phone)).toEqual([]);
    expect(await listRows(phone, "routines")).toHaveLength(2);
    await softDeleteRow(ctx, "plans", plan.id);
    await purgeDeleted(ctx, await previewPurge(ctx));
    expect(JSON.stringify(await buildExport(ctx))).not.toContain("My week");
    expect(await listRows(ctx, "routines")).toHaveLength(2);
    backup.data.plans = [];
    expect(readExport(JSON.stringify(backup)).ok).toBe(false);
  });
});
