import { describe, expect, it, vi } from "vitest";
import { createSound } from "./sound.ts";

describe("createSound", () => {
  it("plays a short tone through Web Audio", () => {
    const start = vi.fn();
    const stop = vi.fn();
    const osc = {
      type: "",
      frequency: { value: 0 },
      connect: vi.fn(() => gain),
      start,
      stop,
    };
    const gain = {
      gain: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
    };
    const Ctor = vi.fn(function (this: Record<string, unknown>) {
      this.currentTime = 0;
      this.destination = {};
      this.state = "running";
      this.createOscillator = () => osc;
      this.createGain = () => gain;
    });
    createSound(Ctor as unknown as typeof AudioContext).play();
    expect(osc.type).toBe("sine");
    expect(osc.frequency.value).toBe(880);
    expect(start).toHaveBeenCalledWith(0);
    expect(stop).toHaveBeenCalledWith(0.25);
  });

  it("no Web Audio: nothing happens", () => {
    expect(() => {
      createSound(undefined).play();
    }).not.toThrow();
  });
});
