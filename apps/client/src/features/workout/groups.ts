import { groupLabels } from "@reptile/shared";
import type { DbContext } from "../../db/context.ts";
import { listRows, updateRow } from "../../db/repository.ts";
import { withTransaction } from "../../db/transaction.ts";

export function saveGroup(
  ctx: DbContext,
  table: "routine_exercises" | "workout_exercises",
  owner: string,
  anchor: string,
  selected: readonly string[],
) {
  return withTransaction(ctx, async (tx) => {
    const rows =
      table === "routine_exercises"
        ? await listRows(tx, table, { where: { routine_id: owner } })
        : await listRows(tx, table, { where: { workout_id: owner } });
    const labels = groupLabels(rows);
    const current = rows.find((r) => r.id === anchor);
    const ids = new Set(selected);
    if (
      !current ||
      ids.size === 1 ||
      rows.filter((r) => ids.has(r.id)).length !== ids.size
    )
      throw new Error("Invalid exercise group");
    const old = labels.has(anchor) ? current.group_id : null;
    const group = old ?? tx.newId();
    for (const row of rows) {
      const member = old !== null && row.group_id === old;
      if (ids.has(row.id) && !member && labels.has(row.id))
        throw new Error("Exercise already grouped");
      if (!ids.has(row.id) && !member) continue;
      const group_id = ids.has(row.id) ? group : null;
      if (row.group_id !== group_id)
        await updateRow(tx, table, row.id, { group_id });
    }
  });
}
