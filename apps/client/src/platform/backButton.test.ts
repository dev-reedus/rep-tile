import { describe, expect, it, vi } from "vitest";
import { installBackButton } from "./backButton.ts";

function setup(canGoBack: boolean) {
  let handler: ((e: { canGoBack: boolean }) => void) | undefined;
  const deps = {
    native: true,
    addListener: vi.fn(
      (_: "backButton", fn: (e: { canGoBack: boolean }) => void) => {
        handler = fn;
      },
    ),
    back: vi.fn(),
    exit: vi.fn(),
  };
  installBackButton(deps);
  return { deps, press: () => handler?.({ canGoBack }) };
}

describe("installBackButton", () => {
  it("goes back in history when it can (e.g. closes the open workout)", () => {
    const { deps, press } = setup(true);
    press();
    expect(deps.back).toHaveBeenCalledOnce();
    expect(deps.exit).not.toHaveBeenCalled();
  });

  it("exits the app at the start of history", () => {
    const { deps, press } = setup(false);
    press();
    expect(deps.exit).toHaveBeenCalledOnce();
    expect(deps.back).not.toHaveBeenCalled();
  });

  it("does nothing on the web", () => {
    const addListener = vi.fn();
    installBackButton({
      native: false,
      addListener,
      back: vi.fn(),
      exit: vi.fn(),
    });
    expect(addListener).not.toHaveBeenCalled();
  });

  it("an open sheet or dialog takes Back first; history stays put", () => {
    let handler: ((e: { canGoBack: boolean }) => void) | undefined;
    const deps = {
      native: true,
      addListener: (
        _: "backButton",
        fn: (e: { canGoBack: boolean }) => void,
      ) => {
        handler = fn;
      },
      back: vi.fn(),
      exit: vi.fn(),
      handle: () => true,
    };
    installBackButton(deps);
    handler?.({ canGoBack: true });
    expect(deps.back).not.toHaveBeenCalled();
    expect(deps.exit).not.toHaveBeenCalled();
  });
});
