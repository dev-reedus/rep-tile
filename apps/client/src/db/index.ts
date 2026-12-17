export {
  createDriver,
  type RawConnection,
  type Row,
  type SqlDriver,
  type SqlValue,
} from "./driver.ts";
export { createContext, type DbContext } from "./context.ts";
export { openDatabase } from "./open.ts";
export { withTransaction } from "./transaction.ts";
export { MIGRATIONS, migrate, type Migration } from "./migrations.ts";
export { IntegrityError, NewerSchemaError, NotFoundError } from "./errors.ts";
export {
  getRow,
  insertRow,
  listRows,
  restoreRow,
  softDeleteRow,
  updateRow,
  type NewRow,
  type RowOf,
  type TableName,
} from "./repository.ts";
export { listOutbox, type OutboxEntry, type OutboxOp } from "./outbox.ts";
export {
  SETTING_IDS,
  getSetting,
  setSetting,
  type SettingKey,
  type SettingValue,
} from "./settings.ts";
export {
  getActiveWorkout,
  getExerciseHistory,
  getPreviousPerformance,
  getWorkoutDetail,
  type WorkoutDetail,
} from "./queries.ts";
export { syncCatalog } from "./catalogSync.ts";
