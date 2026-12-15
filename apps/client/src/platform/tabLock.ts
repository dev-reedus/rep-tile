/**
 * Holds an exclusive Web Lock for this page's lifetime, so only one tab opens
 * the web database (two in-memory copies would overwrite each other's store).
 * Resolves false when another tab already holds it.
 */
export function acquireTabLock(
  locks: LockManager | undefined,
  name = "reptile-db",
): Promise<boolean> {
  if (locks === undefined) return Promise.resolve(true);
  return new Promise<boolean>((resolve, reject) => {
    locks
      .request(name, { ifAvailable: true }, (lock) => {
        if (lock === null) {
          resolve(false);
          return undefined;
        }
        resolve(true);
        // Never settles: the lock is released when the page goes away.
        return new Promise<never>(() => undefined);
      })
      .catch(reject);
  });
}
