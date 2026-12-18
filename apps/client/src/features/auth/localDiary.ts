import { EXPORT_TABLES } from "@reptile/shared";
import type { DbContext } from "../../db/context.ts";
import { syncState } from "../../sync/diary.ts";

// Only after the server confirms the operation and pending sync has stopped.
// On reload, normal boot creates a fresh device and reinstalls the catalog.
export async function finishAccountExit(
  ctx: DbContext,
  owner: string,
  action: "logout" | "delete",
  wipe: boolean,
) {
  if (!wipe && action === "logout") return;
  await ctx.db.transaction(async (tx) => {
    const state = await syncState(tx);
    if (!wipe) {
      await tx.run("DELETE FROM sync_state WHERE owner=?", [owner]);
      return;
    }
    if (state && (state.owner !== owner || state.enabled))
      throw Error("Diary is linked to another account or still syncing");
    for (const table of [
      ...EXPORT_TABLES,
      "settings",
      "sync_state",
      "sync_outbox",
      "purged_rows",
      "device",
    ]) {
      await tx.run("DELETE FROM " + table);
    }
  });
}
