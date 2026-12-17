import { Capacitor } from "@capacitor/core";
import { AuthToken } from "@reptile/shared";
import type { SecureStoragePluginPlugin } from "capacitor-secure-storage-plugin";

export type RefreshStore = {
  read(): Promise<string | null>;
  write(value: string | null): Promise<void>;
};

export function nativeStore(
  key: string,
  plugin: Pick<SecureStoragePluginPlugin, "get" | "keys" | "remove" | "set">,
): RefreshStore {
  const present = async () => (await plugin.keys()).value.includes(key);
  return {
    async read() {
      if (!(await present())) return null;
      return AuthToken.parse((await plugin.get({ key })).value);
    },
    async write(value) {
      if (value === null) {
        if (await present()) await plugin.remove({ key });
        if (await present()) throw Error("Session removal failed");
      } else {
        await plugin.set({ key, value });
        // Some Android implementations resolve even when a write failed.
        if ((await plugin.get({ key })).value !== value)
          throw Error("Session storage failed");
      }
    },
  };
}

// A null store means the browser manages the HttpOnly cookie. Never use
// the plugin's web implementation, which would expose tokens to JavaScript.
export function refreshStore(origin: string): RefreshStore | null {
  if (!Capacitor.isNativePlatform()) return null;
  const load = async () => {
    if (!Capacitor.isPluginAvailable("SecureStoragePlugin"))
      throw Error("Missing secure storage");
    const { SecureStoragePlugin } =
      await import("capacitor-secure-storage-plugin");
    return nativeStore("reptile.refresh." + origin, SecureStoragePlugin);
  };
  return {
    read: async () => (await load()).read(),
    write: async (value) => (await load()).write(value),
  };
}
