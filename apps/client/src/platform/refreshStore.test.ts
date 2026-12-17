import { Capacitor } from "@capacitor/core";
import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { refreshStore } from "./refreshStore.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

it("uses cookies on web and refuses a missing native plugin", async () => {
  const origin = "https://api.example.test";
  vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(false);
  expect(refreshStore(origin)).toBeNull();
  vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
  vi.spyOn(Capacitor, "isPluginAvailable").mockReturnValue(false);
  const store = refreshStore(origin);
  if (!store) throw Error("Unexpected cookie fallback");
  await expect(store.read()).rejects.toThrow("Missing secure storage");
  await expect(store.write("s".repeat(43))).rejects.toThrow(
    "Missing secure storage",
  );
});

it("installs the device-only Keychain patch and disables the Android plaintext fallback", () => {
  // Force a security review on plugin upgrades, even in CI without a device.
  const source = (file: string) =>
    readFileSync(
      new URL(
        "../../node_modules/capacitor-secure-storage-plugin/" + file,
        import.meta.url,
      ),
      "utf8",
    );
  const android = source(
    "android/src/main/java/com/whitestein/securestorage/PasswordStorageHelper.java",
  );
  expect(android).not.toContain("new PasswordStorageHelper_SDK16(");
  expect(android).toContain("if (!ready) throw");
  expect(source("ios/Sources/SecureStoragePlugin/Keychain.swift")).toContain(
    "kSecAttrAccessibleWhenUnlockedThisDeviceOnly",
  );
});
