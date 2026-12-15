import { describe, expect, it } from "vitest";
import { formatElapsed } from "./elapsed.ts";

describe("formatElapsed", () => {
  it("formats minutes and seconds under an hour", () => {
    expect(formatElapsed(0)).toBe("0:00");
    expect(formatElapsed(59_999)).toBe("0:59");
    expect(formatElapsed(61_000)).toBe("1:01");
  });
  it("adds hours from one hour", () => {
    expect(formatElapsed(3_600_000)).toBe("1:00:00");
    expect(formatElapsed(3_725_000)).toBe("1:02:05");
  });
  it("never goes negative (device clock behind the start)", () => {
    expect(formatElapsed(-5_000)).toBe("0:00");
  });
});
