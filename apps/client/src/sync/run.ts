import type { Session } from "../features/auth/session.ts";
import type { DbContext } from "../db/context.ts";
import { notifyDbChanged } from "../db/react/changes.ts";
import { syncDiary, syncState } from "./diary.ts";

const running = new WeakMap<
  DbContext,
  { owner: string; done: Promise<void>; cancel: () => void }
>();
export async function pauseSync(ctx: DbContext, owner: string) {
  const active = running.get(ctx);
  if (active?.owner === owner) active.cancel();
  await ctx.db.run("UPDATE sync_state SET enabled=0 WHERE owner=?", [owner]);
  // Wait for any response already in flight before a local reset.
  if (active?.owner === owner) await active.done.catch(() => undefined);
  notifyDbChanged();
}
export async function runSync(
  ctx: DbContext,
  session: Session,
  manualOwner?: string,
) {
  const state = await syncState(ctx.db);
  if (!manualOwner && !state?.enabled) return;
  const owner = manualOwner ?? state?.owner;
  if (
    !owner ||
    !owner.startsWith(session.origin + "/") ||
    (state && state.owner !== owner)
  )
    throw Error("Different diary owner");
  const prior = running.get(ctx);
  if (prior) {
    if (prior.owner !== owner) throw Error("Different diary owner");
    return prior.done;
  }
  let cancelled = false;
  const done = session
    .transport(owner)
    .then((api) => {
      if (cancelled) throw Error("Sync paused");
      return syncDiary(ctx, owner, api, !!manualOwner);
    })
    .finally(() => {
      running.delete(ctx);
      notifyDbChanged();
    });
  running.set(ctx, {
    owner,
    done,
    cancel() {
      cancelled = true;
    },
  });
  return done;
}
