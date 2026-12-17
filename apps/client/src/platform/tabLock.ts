/**
 * Holds an exclusive Web Lock for this page's lifetime, so only one tab opens
 * the web database (two in-memory copies would overwrite each other's store).
 * Resolves false when another tab already holds it.
 */
export function acquireTabLock(
  locks: LockManager,
  name = "reptile-db",
): Promise<boolean> {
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
 * that had it closes.
 */
export function waitForTabLock(
  locks: LockManager,
  name = "reptile-db",
): Promise<void> {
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

/**
 * A version upgrade needs exclusive access to an IndexedDB database.
 * Hold the upgraded connection open for this page's lifetime. This empty
 * lock database is separate from the store that holds the workout diary.
 */
async function holdIndexedDbLock(): Promise<IDBDatabase> {
  const name = "reptile-tab-lock";
  function open(version?: number) {
    return new Promise<{ db: IDBDatabase; upgraded: boolean }>(
      (resolve, reject) => {
        const request = indexedDB.open(name, version);
        let upgraded = false;
        request.onupgradeneeded = () => {
          upgraded = true;
        };
        request.onerror = () => {
          reject(request.error ?? new Error("Cannot open tab lock"));
        };
        request.onsuccess = () => {
          resolve({ db: request.result, upgraded });
        };
      },
    );
  }
  let version: number | undefined;
  for (;;) {
    try {
      const { db, upgraded } = await open(version);
      if (upgraded) {
        db.onclose = () => {
          window.location.reload();
        };
        return db;
      }
      // A simultaneous opener may have already won this version.
      version = db.version + 1;
      db.close();
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "VersionError"))
        throw error;
      version = undefined;
    }
  }
}

export function indexedDbTabLock() {
  let pending: Promise<IDBDatabase> | undefined;
  const acquire = () =>
    (pending ??= holdIndexedDbLock().catch((error: unknown) => {
      pending = undefined;
      throw error;
    }));
  return {
    lock: async () => {
      // A blocked upgrade queues subsequent opens too. Show the locked
      // screen while the original request continues, including on retry.
      return Promise.race([
        acquire().then(() => true),
        new Promise<boolean>((resolve) => {
          setTimeout(() => {
            resolve(false);
          }, 500);
        }),
      ]);
    },
    waitForLock: async () => {
      await acquire();
    },
  };
}
