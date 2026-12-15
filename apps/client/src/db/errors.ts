/** The row doesn't exist, or is soft-deleted. */
export class NotFoundError extends Error {
  override name = "NotFoundError";
}

/** A local write references a missing or deleted parent row. */
export class IntegrityError extends Error {
  override name = "IntegrityError";
}
