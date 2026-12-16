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

/**
 * Queues for the same lock and holds it once granted: resolves when the tab
 * that had it closes. Never resolves without the Web Locks API.
 */
export function waitForTabLock(
  locks: LockManager | undefined,
  name = "reptile-db",
): Promise<void> {
  if (locks === undefined) return new Promise<void>(() => undefined);
  return new Promise<void>((resolve, reject) => {
    locks
      .request(name, {}, () => {
        resolve();
        // Held for the page's lifetime, like acquireTabLock.
        return new Promise<never>(() => undefined);
      })
      .catch(reject);
  });
}
