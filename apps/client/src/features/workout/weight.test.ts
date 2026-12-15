import { describe, expect, it } from "vitest";
import {
  formatWeight,
  parseRepsInput,
  parseWeightInput,
  stepWeight,
  weightStep,
} from "./weight.ts";

describe("parseWeightInput", () => {
  it("accepts comma or dot decimals", () => {
    expect(parseWeightInput("32,5", "weighted")).toEqual({
      ok: true,
      value: 32.5,
    });
    expect(parseWeightInput(" 32.25 ", "weighted")).toEqual({
      ok: true,
      value: 32.25,
    });
  });
  it("rejects more than two decimals and non-numbers", () => {
    expect(parseWeightInput("32.125", "weighted")).toEqual({ ok: false });
    expect(parseWeightInput("abc", "weighted")).toEqual({ ok: false });
    expect(parseWeightInput("1.2.3", "weighted")).toEqual({ ok: false });
  });
  it("empty clears the weight", () => {
    expect(parseWeightInput("", "weighted")).toEqual({ ok: true, value: null });
  });
  it("negative only for bodyweight (assisted), with - or −", () => {
    expect(parseWeightInput("-20", "weighted")).toEqual({ ok: false });
    expect(parseWeightInput("-20", "bodyweight")).toEqual({
      ok: true,
      value: -20,
    });
    expect(parseWeightInput("−20", "bodyweight")).toEqual({
      ok: true,
      value: -20,
    });
    expect(parseWeightInput("+10", "bodyweight")).toEqual({
      ok: true,
      value: 10,
    });
  });
});

describe("parseRepsInput", () => {
  it("accepts integers 0–999", () => {
    expect(parseRepsInput("5")).toEqual({ ok: true, value: 5 });
    expect(parseRepsInput("")).toEqual({ ok: true, value: null });
    expect(parseRepsInput("5.5")).toEqual({ ok: false });
    expect(parseRepsInput("1000")).toEqual({ ok: false });
    expect(parseRepsInput("-1")).toEqual({ ok: false });
  });
});

describe("stepWeight", () => {
  it("steps 2.5 kg and 5 lb", () => {
    expect(weightStep("kg")).toBe(2.5);
    expect(weightStep("lb")).toBe(5);
    expect(stepWeight(97.5, "kg", 1, "weighted")).toBe(100);
    expect(stepWeight(null, "lb", 1, "weighted")).toBe(5);
  });
  it("weighted never goes below zero", () => {
    expect(stepWeight(0, "kg", -1, "weighted")).toBe(0);
    expect(stepWeight(1, "kg", -1, "weighted")).toBe(0);
  });
  it("bodyweight crosses zero into assistance", () => {
    expect(stepWeight(2.5, "kg", -1, "bodyweight")).toBe(0);
    expect(stepWeight(0, "kg", -1, "bodyweight")).toBe(-2.5);
  });
  it("does not drift", () => {
    let v: number | null = 0.1;
    for (let i = 0; i < 40; i++) v = stepWeight(v, "kg", 1, "weighted");
    expect(v).toBe(100.1);
  });
});

describe("formatWeight", () => {
  it("formats in the locale", () => {
    expect(formatWeight(32.5, "weighted", "it")).toBe("32,5");
    expect(formatWeight(32.5, "weighted", "en")).toBe("32.5");
    expect(formatWeight(100, "weighted", "en")).toBe("100");
    expect(formatWeight(null, "weighted", "en")).toBe("");
  });
  it("shows bodyweight as BW, +load or −assist", () => {
    expect(formatWeight(null, "bodyweight", "en")).toBe("BW");
    expect(formatWeight(0, "bodyweight", "en")).toBe("BW");
    expect(formatWeight(10, "bodyweight", "en")).toBe("+10");
    expect(formatWeight(-20, "bodyweight", "en")).toBe("−20");
  });
});
