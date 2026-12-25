import { registerPlugin } from "@capacitor/core";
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

const disk = registerPlugin<{ available(): Promise<{ bytes: number }> }>(
  "DiaryStorage",
);

export async function availableBytes(native: boolean): Promise<number | null> {
  try {
    if (native) {
      const { bytes } = await disk.available();
      return Number.isFinite(bytes) && bytes >= 0 ? bytes : null;
    }
    const { quota, usage } = await navigator.storage.estimate();
    if (
      quota === undefined ||
      usage === undefined ||
      !Number.isFinite(quota) ||
      !Number.isFinite(usage) ||
      quota <= 0 ||
      usage < 0
    )
      return null;
    return Math.max(0, quota - usage);
  } catch {
    return null;
  }
}
