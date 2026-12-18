ALTER TABLE users ADD COLUMN sync_cursor bigint NOT NULL DEFAULT 0;

CREATE TABLE sync_rows (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  table_name text NOT NULL,
  row_id uuid NOT NULL,
  server_seq bigint NOT NULL,
  ordered_at bigint NOT NULL,
  mutation text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  snapshot jsonb NOT NULL,
  PRIMARY KEY (user_id, table_name, row_id),
  UNIQUE (user_id, server_seq)
);

CREATE INDEX sync_retention ON sync_rows (received_at)
  WHERE snapshot->'row'->>'deleted_at' IS NOT NULL AND NOT snapshot ? 'expired';

-- Remember superseded writes as well. A lost response can arrive after
-- another phone has edited the same row.
CREATE TABLE sync_receipts (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mutation text NOT NULL,
  PRIMARY KEY (user_id, mutation)
);
