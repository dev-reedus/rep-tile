// Device-local guard against undo or Merge restoring permanently cleared data.
// The synced tables retain ordinary, schema-valid deletion markers.
export const SCHEMA_V4: readonly string[] = [
  `CREATE TABLE purged_rows (
    table_name TEXT NOT NULL,
    row_id TEXT NOT NULL,
    PRIMARY KEY (table_name, row_id)
  )`,
];
