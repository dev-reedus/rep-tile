// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NoteField } from "./NoteField.tsx";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const field = () => screen.getByRole("textbox", { name: "Note for Bench" });
const type = (text: string) => {
  fireEvent.change(field(), { target: { value: text } });
};

function setup(initial = "") {
  const onSave = vi.fn<(text: string) => void>();
  const onEmptyBlur = vi.fn<() => void>();
  const view = render(
    <NoteField
      label="Note for Bench"
      initial={initial}
      onSave={onSave}
      onEmptyBlur={onEmptyBlur}
    />,
  );
  return { onSave, onEmptyBlur, view };
}

describe("NoteField", () => {
  it("saves once, 400 ms after typing stops", () => {
    const { onSave } = setup();
    type("a");
    type("ab");
    type("abc");
    act(() => {
      vi.advanceTimersByTime(399);
    });
    expect(onSave).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(onSave.mock.calls).toEqual([["abc"]]);
  });

  it("blur saves the latest text at once, and not twice", () => {
    const { onSave } = setup("seat 3");
    type("seat 4");
    fireEvent.blur(field());
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onSave.mock.calls).toEqual([["seat 4"]]);
  });

  it("unmount flushes the pending text", () => {
    const { onSave, view } = setup();
    type("left shoulder");
    view.unmount();
    expect(onSave.mock.calls).toEqual([["left shoulder"]]);
  });

  it("saves at once when the app goes to the background", () => {
    const { onSave } = setup();
    type("left shoulder");
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "hidden",
    });
    try {
      document.dispatchEvent(new Event("visibilitychange"));
    } finally {
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        get: () => "visible",
      });
    }
    expect(onSave.mock.calls).toEqual([["left shoulder"]]);
  });

  it("leaving it blank reports it", () => {
    const { onEmptyBlur } = setup("x");
    type("   ");
    fireEvent.blur(field());
    expect(onEmptyBlur).toHaveBeenCalledOnce();
  });

  it("caps at 500 characters and grows with its lines", () => {
    setup("one\ntwo\nthree");
    expect(field()).toHaveAttribute("maxLength", "500");
    expect(Number(field().getAttribute("rows"))).toBeGreaterThanOrEqual(3);
  });

  it("can take focus when opened", () => {
    render(
      <NoteField
        label="Note for Bench"
        initial=""
        autoFocus
        onSave={vi.fn()}
      />,
    );
    expect(document.activeElement).toBe(field());
  });
});
