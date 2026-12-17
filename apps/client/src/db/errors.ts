/** The row doesn't exist, or is soft-deleted. */
export class NotFoundError extends Error {
  override name = "NotFoundError";
}

/** A local write references a missing or deleted parent row. */
export class IntegrityError extends Error {
  override name = "IntegrityError";
}

/** The stored schema was written by a newer app version than this one. */
export class NewerSchemaError extends Error {
  override name = "NewerSchemaError";
}

/** SQLite changed in memory, but the web store could not confirm the save. */
export class PersistenceError extends Error {
  override name = "PersistenceError";
}
