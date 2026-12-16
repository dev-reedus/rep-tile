import { afterEach, describe, expect, it, vi } from "vitest";
import { handleBack, pushBackHandler } from "./backHandlers.ts";

const undo: (() => void)[] = [];
afterEach(() => {
  for (const u of undo.splice(0)) u();
});

describe("back handlers", () => {
  it("nothing registered: Back is not handled", () => {
    expect(handleBack()).toBe(false);
  });

  it("the last one registered (the top sheet) runs, only it", () => {
    const outer = vi.fn();
    const inner = vi.fn();
    undo.push(pushBackHandler(outer), pushBackHandler(inner));
    expect(handleBack()).toBe(true);
    expect(inner).toHaveBeenCalledOnce();
    expect(outer).not.toHaveBeenCalled();
  });

  it("unregistering hands Back to the one below", () => {
    const outer = vi.fn();
    undo.push(pushBackHandler(outer));
    const removeInner = pushBackHandler(vi.fn());
    removeInner();
    handleBack();
    expect(outer).toHaveBeenCalledOnce();
  });
});
