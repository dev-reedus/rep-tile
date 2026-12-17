// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { initI18n } from "../i18n/i18n.ts";
import en from "../i18n/en.json";
import { DelayedSkeleton } from "./DelayedSkeleton.tsx";

beforeAll(async () => {
  await initI18n("en");
});

afterEach(() => {
  vi.useRealTimers();
});

describe("DelayedSkeleton", () => {
  it("only shows and announces a placeholder after 300 ms", () => {
    vi.useFakeTimers();
    const view = render(<DelayedSkeleton>Placeholder</DelayedSkeleton>);
    act(() => {
      vi.advanceTimersByTime(299);
    });
    expect(screen.queryByRole("status")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.getByRole("status")).toHaveTextContent(en.common.loading);
    expect(screen.getByText("Placeholder")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    view.unmount();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("cancels the delay when data arrives quickly", () => {
    vi.useFakeTimers();
    const view = render(<DelayedSkeleton>Placeholder</DelayedSkeleton>);
    view.rerender(<div>Ready</div>);
    expect(vi.getTimerCount()).toBe(0);
    expect(screen.queryByText("Placeholder")).toBeNull();
  });
});
