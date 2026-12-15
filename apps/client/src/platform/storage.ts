/**
 * Asks the browser not to evict our storage (Safari may otherwise drop it
 * after ~7 days without a visit). Native storage is always persistent.
 */
export async function requestPersistentStorage(
  storage: StorageManager | undefined,
  native: boolean,
): Promise<boolean> {
  if (native) return true;
  if (storage?.persisted === undefined) return false;
  try {
    if (await storage.persisted()) return true;
    return await storage.persist();
  } catch {
    return false;
  }
}
