import type { DbContext } from "./context.ts";

/**
 * Runs several repository/query calls as one transaction.
 *
 * Inside `fn`, use only the `tx` context it receives. Calling a repository
 * with the outer `ctx` there would queue behind this very transaction and
 * hang every database call.
 */
export function withTransaction<T>(
  ctx: DbContext,
  fn: (tx: DbContext) => Promise<T>,
): Promise<T> {
  return ctx.db.transaction((db) => fn({ ...ctx, db }));
}
