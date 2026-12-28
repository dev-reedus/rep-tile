import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CATALOG_HASH, CATALOG_VERSION } from "./version.ts";

describe("catalog version", () => {
  it("is bumped whenever the catalog changes", () => {
    const hash = createHash("sha256")
      .update(
        readFileSync(new URL("./generated/catalog.json", import.meta.url)),
      )
      .update(
        readFileSync(new URL("./generated/movekit.json", import.meta.url)),
      )
      .digest("hex");
    expect(
      CATALOG_HASH,
      `catalog changed: bump CATALOG_VERSION (now ${String(CATALOG_VERSION)}) and set CATALOG_HASH to ${hash}`,
    ).toBe(hash);
  });
});
