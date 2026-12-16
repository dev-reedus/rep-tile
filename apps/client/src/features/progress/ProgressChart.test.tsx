// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ProgressChart from "./ProgressChart.tsx";
import type { Point } from "./progressData.ts";

// jsdom has no layout: give the chart a fixed size.
vi.mock("recharts", async (importOriginal) => {
  const mod = await importOriginal<typeof import("recharts")>();
  return {
    ...mod,
    ResponsiveContainer: ({ children }: { children: ReactNode }) => (
      <mod.ResponsiveContainer width={320} height={220}>
        {children}
      </mod.ResponsiveContainer>
    ),
  };
});

afterEach(() => {
  cleanup();
});

const pts: Point[] = [
  {
    workoutId: "a",
    startedAt: "2026-11-01T10:00:00Z",
    localDate: "2026-11-01",
    value: 100,
  },
  {
    workoutId: "b",
    startedAt: "2026-11-08T10:00:00Z",
    localDate: "2026-11-08",
    value: 105,
  },
  {
    workoutId: "c",
    startedAt: "2026-11-15T10:00:00Z",
    localDate: "2026-11-15",
    value: 110,
  },
];

describe("ProgressChart", () => {
  it("is a figure named by its summary", () => {
    render(
      <ProgressChart
        points={pts}
        metric="e1rm"
        unit="kg"
        locale="en"
        selected={null}
        onSelect={vi.fn()}
        label="e1RM, last 3 months: from 100 to 110 kg over 3 workouts"
      />,
    );
    expect(
      screen.getByRole("figure", {
        name: "e1RM, last 3 months: from 100 to 110 kg over 3 workouts",
      }),
    ).toBeInTheDocument();
  });
});
