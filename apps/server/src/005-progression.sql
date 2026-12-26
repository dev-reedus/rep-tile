-- Old snapshots omit the optional step. New rows may explicitly turn it off.
ALTER TABLE sync_rows ADD CONSTRAINT positive_progression_step CHECK (
  table_name <> 'routine_exercises'
  OR snapshot #>> '{row,progression_step}' IS NULL
  OR (jsonb_typeof(snapshot #> '{row,progression_step}') = 'number'
      AND (snapshot #>> '{row,progression_step}')::numeric > 0)
);
