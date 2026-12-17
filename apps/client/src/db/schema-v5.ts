// Plan entries reference routines. Deleting a plan only removes its entries.
const sync = `id TEXT PRIMARY KEY NOT NULL,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT, user_id TEXT`;

export const SCHEMA_V5: readonly string[] = [
  `CREATE TABLE plans (${sync}, name TEXT NOT NULL)`,
  `CREATE TABLE plan_routines (${sync}, plan_id TEXT NOT NULL,
     routine_id TEXT NOT NULL, position INTEGER NOT NULL)`,
  "CREATE INDEX plan_routines_plan ON plan_routines(plan_id)",
  "CREATE INDEX plan_routines_routine ON plan_routines(routine_id)",
];
