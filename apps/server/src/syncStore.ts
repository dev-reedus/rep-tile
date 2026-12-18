import {
  orderedAt,
  SYNC_LIMIT,
  type Remote,
  type SyncPage,
  type SyncPush,
  type SyncResult,
} from "@reptile/shared";
import type { Pool } from "pg";
import { transaction } from "./transaction.ts";

type Stored = {
  server_seq: string;
  ordered_at: string;
  mutation: string;
  snapshot: Remote;
};

// Lock the account until commit. A global sequence could expose a later
// committed write before an earlier one and let readers skip the earlier row.
export function push(pool: Pool, user: string, batch: SyncPush) {
  return transaction(pool, async (tx) => {
    const {
      rows: [owner],
    } = await tx.query<{ sync_cursor: string }>(
      "SELECT sync_cursor FROM users WHERE id=$1 FOR UPDATE",
      [user],
    );
    if (!owner || batch.since > Number(owner.sync_cursor)) return null;
    let seq = Number(owner.sync_cursor);
    const received = Date.now();
    const result: SyncResult = { accepted: [], conflicts: [] };
    for (const { table, row, mutation } of batch.changes) {
      const key = [user, table, row.id];
      const {
        rows: [old],
      } = await tx.query<Stored>(
        "SELECT server_seq,ordered_at,mutation,snapshot FROM sync_rows WHERE user_id=$1 AND table_name=$2 AND row_id=$3",
        key,
      );
      if (old?.mutation === mutation) {
        result.accepted.push(mutation);
        continue;
      }
      const receipt = await tx.query(
        "INSERT INTO sync_receipts VALUES ($1,$2) ON CONFLICT DO NOTHING",
        [user, mutation],
      );
      const time = orderedAt(row.updated_at, batch.now, received);
      if (
        old &&
        (!receipt.rowCount ||
          (Number(old.server_seq) > batch.since &&
            ("expired" in old.snapshot || time < Number(old.ordered_at))))
      ) {
        result.conflicts.push(old.snapshot);
        continue;
      }
      if (!receipt.rowCount) throw Error("Reused sync mutation");
      // Ownership comes exclusively from the session. Keep portable rows account-neutral.
      const snapshot = { table, row: { ...row, user_id: null } };
      await tx.query(
        `INSERT INTO sync_rows(user_id,table_name,row_id,server_seq,ordered_at,mutation,snapshot)
    VALUES($1,$2,$3,$4,$5,$6,$7)
    ON CONFLICT(user_id,table_name,row_id) DO UPDATE SET
    received_at=now(),server_seq=excluded.server_seq,ordered_at=excluded.ordered_at,mutation=excluded.mutation,snapshot=excluded.snapshot`,
        [...key, ++seq, time, mutation, snapshot],
      );
      result.accepted.push(mutation);
    }
    await tx.query("UPDATE users SET sync_cursor=$2 WHERE id=$1", [user, seq]);
    return result;
  });
}

export async function pull(
  pool: Pool,
  user: string,
  since: number,
): Promise<SyncPage | null> {
  const {
    rows: [owner],
  } = await pool.query<{ sync_cursor: string }>(
    "SELECT sync_cursor FROM users WHERE id=$1",
    [user],
  );
  if (!owner || since > Number(owner.sync_cursor)) return null;
  const { rows } = await pool.query<Stored>(
    `SELECT server_seq,snapshot FROM sync_rows
 WHERE user_id=$1 AND server_seq>$2 ORDER BY server_seq LIMIT $3`,
    [user, since, SYNC_LIMIT + 1],
  );
  const more = rows.length > SYNC_LIMIT;
  if (more) rows.pop();
  return {
    more,
    cursor: Number(rows.at(-1)?.server_seq ?? since),
    changes: rows.map((r) => r.snapshot),
  };
}

// Age from server receipt, never the phone clock. Retired exercises and
// routines can still supply names for visible history on a new device.
export async function pruneSync(pool: Pool) {
  await pool.query(`UPDATE sync_rows r SET snapshot=jsonb_build_object(
   'expired',true,'table',r.table_name,
   'row',jsonb_build_object('id',r.row_id,'deleted_at',r.snapshot->'row'->>'deleted_at'))
 WHERE r.received_at < now()-interval '90 days'
 AND r.snapshot->'row'->>'deleted_at' IS NOT NULL AND NOT r.snapshot ? 'expired'
 AND (r.table_name NOT IN ('exercises','routines') OR NOT EXISTS (
   SELECT 1 FROM sync_rows c WHERE c.user_id=r.user_id AND c.snapshot->'row'->>'deleted_at' IS NULL
   AND (c.snapshot->'row'->>'exercise_id'=r.row_id::text OR c.snapshot->'row'->>'routine_id'=r.row_id::text)
 ))`);
}
