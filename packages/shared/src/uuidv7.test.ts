import { describe, expect, test } from "vitest";
import { z } from "zod";
import { isUuidV7, uuidv7 } from "./uuidv7.ts";

const fill = (byte: number) => (n: number) => new Uint8Array(n).fill(byte);

describe("uuidv7", () => {
  test("encodes the timestamp and version/variant bits (zero randomness)", () => {
    expect(uuidv7({ now: () => 0x017f22e279b0, random: fill(0x00) })).toBe(
      "017f22e2-79b0-7000-8000-000000000000",
    );
  });

  test("masks random bits around version and variant (all-ones randomness)", () => {
    expect(uuidv7({ now: () => 0x017f22e279b0, random: fill(0xff) })).toMatch(
      /-7fff-bfff-ffffffffffff$/,
    );
  });

  test("default calls are unique and valid", () => {
    const ids = Array.from({ length: 1000 }, () => uuidv7());
    expect(new Set(ids).size).toBe(1000);
    for (const id of ids) {
      expect(isUuidV7(id)).toBe(true);
      expect(z.uuid().parse(id)).toBe(id);
    }
  });

  test("ids sort in time order", () => {
    const early = uuidv7({ now: () => 1000 });
    const late = uuidv7({ now: () => 2000 });
    expect([late, early].sort()).toEqual([early, late]);
  });
});

describe("isUuidV7", () => {
  test("rejects a v4 uuid", () => {
    expect(isUuidV7("9b2f6c1e-3d4a-4f5b-8c6d-7e8f9a0b1c2d")).toBe(false);
  });

  test("rejects garbage", () => {
    expect(isUuidV7("not-a-uuid")).toBe(false);
  });
});
