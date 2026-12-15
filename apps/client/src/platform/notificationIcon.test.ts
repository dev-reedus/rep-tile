import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import config from "../../capacitor.config.ts";

const res = fileURLToPath(
  new URL("../../android/app/src/main/res/", import.meta.url),
);

describe("Android notification icon", () => {
  it("uses the app's own monochrome icon, tinted with the accent", () => {
    const ln = config.plugins?.LocalNotifications;
    expect(ln?.smallIcon).toBe("ic_stat_rest");
    expect(ln?.iconColor).toBe("#1f8a3b");
    const file = `${res}drawable/ic_stat_rest.xml`;
    expect(existsSync(file)).toBe(true);
    const xml = readFileSync(file, "utf8");
    expect(xml).toContain("<vector");
    expect(xml).toContain('android:fillColor="#FFFFFFFF"');
  });
});
