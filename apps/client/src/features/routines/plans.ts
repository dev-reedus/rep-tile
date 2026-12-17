import type { Plan } from "@reptile/shared";
import type { DbContext } from "../../db/context.ts";
import {
  insertRow,
  listRows,
  softDeleteRow,
  updateRow,
} from "../../db/repository.ts";
import { withTransaction } from "../../db/transaction.ts";
import type { StarterId } from "./starters.ts";
import { createRoutine, createFromStarter, deleteRoutine } from "./actions.ts";

export type PlanDetail = Pick<Plan, "id" | "name"> & { routineIds: string[] };
export type PlanEntry = { routineId: string } | { name: string };

export async function listPlans(ctx: DbContext): Promise<PlanDetail[]> {
  const plans = await listRows(ctx, "plans");
  const byPlan = new Map<string, string[]>();
  for (const link of await listRows(ctx, "plan_routines")) {
    const ids = byPlan.get(link.plan_id) ?? [];
    ids.push(link.routine_id);
    byPlan.set(link.plan_id, ids);
  }
  return plans.map(({ id, name }) => ({
    id,
    name,
    routineIds: byPlan.get(id) ?? [],
  }));
}

/** Save a draft atomically. Keep existing link IDs, including repeated uses of one routine. */
export function savePlan(
  ctx: DbContext,
  id: string | null,
  name: string,
  entries: readonly PlanEntry[],
): Promise<Plan> {
  return withTransaction(ctx, async (tx) => {
    if (!entries.length) throw new RangeError("A plan needs a routine");
    const plan =
      id === null
        ? await insertRow(tx, "plans", { name })
        : await updateRow(tx, "plans", id, { name });
    const previous = await listRows(tx, "plan_routines", {
      where: { plan_id: plan.id },
    });
    for (const [position, entry] of entries.entries()) {
      const routine_id =
        "name" in entry
          ? (await createRoutine(tx, entry.name)).id
          : entry.routineId;
      const found = previous.findIndex((row) => row.routine_id === routine_id);
      const [link] = found < 0 ? [] : previous.splice(found, 1);
      if (!link)
        await insertRow(tx, "plan_routines", {
          plan_id: plan.id,
          routine_id,
          position,
        });
      else if (link.position !== position)
        await updateRow(tx, "plan_routines", link.id, { position });
    }
    for (const link of previous)
      await softDeleteRow(tx, "plan_routines", link.id);
    return plan;
  });
}

export function addStarterPlan(
  ctx: DbContext,
  id: StarterId,
  t: (key: string) => string,
) {
  return withTransaction(ctx, async (tx) => {
    const base = t(`routines.starters.${id}`);
    const names = new Set((await listRows(tx, "plans")).map((p) => p.name));
    let name = base;
    for (let copy = 2; names.has(name); copy++)
      name = `${base} (${String(copy)})`;
    const routines = await createFromStarter(tx, id, t);
    const plan = await savePlan(
      tx,
      null,
      name,
      routines.map((r) => ({ routineId: r.id })),
    );
    return { planId: plan.id, routineIds: routines.map((r) => r.id) };
  });
}
export type AddedPlan = Awaited<ReturnType<typeof addStarterPlan>>;
export function undoStarterPlan(ctx: DbContext, made: AddedPlan) {
  return withTransaction(ctx, async (tx) => {
    await softDeleteRow(tx, "plans", made.planId);
    for (const id of made.routineIds) await deleteRoutine(tx, id);
  });
}
