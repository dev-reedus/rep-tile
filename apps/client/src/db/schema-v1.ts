// Schema v1. Shipped migrations are never edited: add a new one instead.
// No FOREIGN KEY constraints: sync can deliver a child before its parent,
// so integrity is enforced by the repositories (local writes only).

const SYNC_COLUMNS = `
  id TEXT PRIMARY KEY NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  user_id TEXT`;

export const SCHEMA_V1: readonly string[] = [
  `CREATE TABLE exercises (${SYNC_COLUMNS},
    name TEXT NOT NULL,
    aliases TEXT NOT NULL,
    equipment TEXT NOT NULL,
    primary_muscles TEXT NOT NULL,
    secondary_muscles TEXT NOT NULL,
    is_custom INTEGER NOT NULL,
    default_rest_sec INTEGER NOT NULL,
    unit_override TEXT,
    image_key TEXT,
    source TEXT NOT NULL
  )`,
  `CREATE TABLE routines (${SYNC_COLUMNS},
    name TEXT NOT NULL,
    notes TEXT,
    position INTEGER NOT NULL
  )`,
  `CREATE TABLE routine_exercises (${SYNC_COLUMNS},
    routine_id TEXT NOT NULL,
    exercise_id TEXT NOT NULL,
    position INTEGER NOT NULL,
    target_sets INTEGER NOT NULL,
    target_reps_min INTEGER NOT NULL,
    target_reps_max INTEGER NOT NULL,
    rest_sec INTEGER NOT NULL,
    group_id TEXT
  )`,
  `CREATE TABLE workouts (${SYNC_COLUMNS},
    started_at TEXT NOT NULL,
    ended_at TEXT,
    local_date TEXT NOT NULL,
    timezone TEXT NOT NULL,
    routine_id TEXT,
    notes TEXT
  )`,
  `CREATE TABLE workout_exercises (${SYNC_COLUMNS},
    workout_id TEXT NOT NULL,
    exercise_id TEXT NOT NULL,
    position INTEGER NOT NULL,
    notes TEXT,
    group_id TEXT
  )`,
  `CREATE TABLE sets (${SYNC_COLUMNS},
    workout_exercise_id TEXT NOT NULL,
    position INTEGER NOT NULL,
    set_type TEXT NOT NULL,
    weight_value REAL,
    weight_unit TEXT NOT NULL,
    reps INTEGER,
    rir INTEGER,
    completed_at TEXT
  )`,
  `CREATE TABLE settings (${SYNC_COLUMNS},
    key TEXT NOT NULL UNIQUE,
    value TEXT NOT NULL
  )`,
  // ---- Local-only ----
  `CREATE TABLE sync_outbox (
    table_name TEXT NOT NULL,
    row_id TEXT NOT NULL,
    op TEXT NOT NULL CHECK (op IN ('upsert', 'delete')),
    created_at TEXT NOT NULL,
    PRIMARY KEY (table_name, row_id)
  )`,
  `CREATE TABLE sync_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    cursor INTEGER,
    last_sync_at TEXT
  )`,
  `CREATE TABLE device (
    id TEXT PRIMARY KEY NOT NULL,
    created_at TEXT NOT NULL
  )`,
  "CREATE INDEX idx_routine_exercises_routine ON routine_exercises (routine_id)",
  "CREATE INDEX idx_routine_exercises_exercise ON routine_exercises (exercise_id)",
  "CREATE INDEX idx_workouts_started_at ON workouts (started_at)",
  "CREATE INDEX idx_workouts_routine ON workouts (routine_id)",
  "CREATE INDEX idx_workout_exercises_workout ON workout_exercises (workout_id)",
  "CREATE INDEX idx_workout_exercises_exercise ON workout_exercises (exercise_id)",
  "CREATE INDEX idx_sets_workout_exercise ON sets (workout_exercise_id)",
];
