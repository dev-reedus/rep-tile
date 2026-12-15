import { describe, expect, test } from "vitest";
import { z } from "zod";
import { createUuidV7, isUuidV7, uuidv7 } from "./uuidv7.ts";

const fill = (byte: number) => (n: number) => new Uint8Array(n).fill(byte);
const TS = 0x017f22e279b0;

describe("createUuidV7", () => {
  test("encodes the timestamp and version/variant bits (zero randomness)", () => {
    expect(createUuidV7({ now: () => TS, random: fill(0x00) })()).toBe(
      "017f22e2-79b0-7000-8000-000000000000",
    );
  });

  test("masks random bits around version and variant (all-ones randomness)", () => {
    expect(createUuidV7({ now: () => TS, random: fill(0xff) })()).toMatch(
      /-7fff-bfff-ffffffffffff$/,
    );
  });

  test("ids from later milliseconds sort later", () => {
    let t = 1000;
    const next = createUuidV7({ now: () => t });
    const early = next();
    t = 2000;
    const late = next();
    expect([late, early].sort()).toEqual([early, late]);
  });

  test("ids in the same millisecond are strictly increasing", () => {
    const next = createUuidV7({ now: () => TS });
    const ids = Array.from({ length: 50 }, () => next());
    expect([...ids].sort()).toEqual(ids);
    expect(new Set(ids).size).toBe(50);
  });

  test("same-millisecond ids increment the random part", () => {
    const next = createUuidV7({ now: () => TS, random: fill(0x00) });
    next();
    expect(next()).toBe("017f22e2-79b0-7000-8000-000000000001");
  });

  test("a clock that goes backwards still yields increasing ids", () => {
    let t = 2000;
    const next = createUuidV7({ now: () => t });
    const first = next();
    t = 1000;
    const second = next();
    expect(second > first).toBe(true);
  });

  test("random counter overflow moves to the next millisecond", () => {
    const next = createUuidV7({ now: () => TS, random: fill(0xff) });
    next();
    expect(next().startsWith("017f22e2-79b1-")).toBe(true);
  });

  test("throws when the random source returns too few bytes", () => {
    const next = createUuidV7({ random: () => new Uint8Array(4) });
    expect(() => next()).toThrow(RangeError);
  });

  test.each([-1, 2 ** 48, Number.NaN])(
    "throws on out-of-range timestamp %s",
    (ts) => {
      expect(() => createUuidV7({ now: () => ts })()).toThrow(RangeError);
    },
  );
});

describe("uuidv7", () => {
  test("default calls are unique, ordered and valid", () => {
    const ids = Array.from({ length: 1000 }, () => uuidv7());
    expect(new Set(ids).size).toBe(1000);
    expect([...ids].sort()).toEqual(ids);
    for (const id of ids) {
      expect(isUuidV7(id)).toBe(true);
      expect(z.uuid().parse(id)).toBe(id);
    }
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
