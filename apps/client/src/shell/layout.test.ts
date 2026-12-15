import { describe, expect, it } from "vitest";
import { RootSearchSchema } from "../router.tsx";
import { layoutModeFor } from "./layout.ts";

describe("layoutModeFor", () => {
  it("uses the 640 and 1024 breakpoints", () => {
    expect(layoutModeFor(639)).toBe("phone");
    expect(layoutModeFor(640)).toBe("tablet");
    expect(layoutModeFor(1023)).toBe("tablet");
    expect(layoutModeFor(1024)).toBe("desktop");
  });
});

describe("RootSearchSchema", () => {
  it("keeps workout=open and drops anything else", () => {
    expect(RootSearchSchema.parse({ workout: "open" })).toEqual({
      workout: "open",
    });
    expect(RootSearchSchema.parse({ workout: "x" })).toEqual({});
    expect(RootSearchSchema.parse({})).toEqual({});
  });
});
