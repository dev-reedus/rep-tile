// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { initI18n } from "../i18n/i18n.ts";
import type { IsoDay, YearMonth } from "./calendar.ts";
import { MonthCalendar } from "./MonthCalendar.tsx";

afterEach(() => {
  cleanup();
});

function Harness({ start }: { start: YearMonth }) {
  const [month, setMonth] = useState(start);
  const [selected, setSelected] = useState<IsoDay | null>(null);
  return (
    <>
      <MonthCalendar
        month={month}
        selected={selected}
        marked={
          new Map([
            ["2026-12-08", { count: 1, areas: ["chest", "shoulders"] }],
            ["2026-12-09", { count: 2, areas: [] }],
          ])
        }
        min={{ year: 2025, month: 11 }}
        max={{ year: 2026, month: 12 }}
        today="2026-12-15"
        onMonthChange={setMonth}
        onSelect={setSelected}
      />
      <p data-testid="selected">{selected ?? "none"}</p>
    </>
  );
}

const grid = () => screen.getByRole("grid");

describe("MonthCalendar", () => {
  it("Italian weeks start on Monday, English on Sunday", async () => {
    await initI18n("it");
    const { unmount } = render(<Harness start={{ year: 2026, month: 12 }} />);
    expect(grid()).toHaveAccessibleName("dicembre 2026");
    expect(within(grid()).getAllByRole("columnheader")[0]).toHaveAccessibleName(
      "lunedì",
    );
    unmount();
    await initI18n("en");
    render(<Harness start={{ year: 2026, month: 12 }} />);
    expect(grid()).toHaveAccessibleName("December 2026");
    expect(within(grid()).getAllByRole("columnheader")[0]).toHaveAccessibleName(
      "Sunday",
    );
  });

  it("names days with their workouts and today", async () => {
    await initI18n("en");
    render(<Harness start={{ year: 2026, month: 12 }} />);
    expect(
      screen.getByRole("button", {
        name: "Tuesday, December 8, 2026, 1 workout: Chest, Shoulders",
      }),
    ).toHaveTextContent(/^8$/);
    const dots = screen
      .getByRole("button", { name: /December 8,/ })
      .querySelectorAll("[data-area]");
    expect([...dots].map((d) => d.getAttribute("data-area"))).toEqual([
      "chest",
      "shoulders",
    ]);
    // The legend names only the colours in view.
    expect(screen.getByText("Shoulders")).toBeVisible();
    expect(screen.queryByText("Legs")).toBeNull();
    expect(
      screen.getByRole("button", {
        name: "Wednesday, December 9, 2026, 2 workouts",
      }),
    ).toHaveTextContent(/^9$/);
    expect(
      screen.getByRole("button", { name: "Tuesday, December 15, 2026, today" }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /December 9,/ }));
    expect(screen.getByTestId("selected")).toHaveTextContent("2026-12-09");
    expect(
      screen
        .getByRole("button", { name: /December 9,/ })
        .closest('[role="gridcell"]'),
    ).toHaveAttribute("aria-selected", "true");
  });

  it("one tab stop; arrows and Page keys move, crossing months", async () => {
    await initI18n("en");
    render(<Harness start={{ year: 2026, month: 12 }} />);
    const stops = within(grid())
      .getAllByRole("button")
      .filter((b) => b.tabIndex === 0);
    expect(stops).toHaveLength(1);
    expect(stops[0]).toHaveAccessibleName(/December 8,/);
    stops[0]?.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(document.activeElement).toHaveAccessibleName(/December 9,/);
    await userEvent.keyboard("{ArrowDown}");
    expect(document.activeElement).toHaveAccessibleName(/December 16,/);
    await userEvent.keyboard("{PageUp}");
    expect(grid()).toHaveAccessibleName("November 2026");
    expect(document.activeElement).toHaveAccessibleName(/November 16,/);
    await userEvent.keyboard("{Enter}");
    expect(screen.getByTestId("selected")).toHaveTextContent("2026-11-16");
  });

  it("‹ › stop at the range; the month title jumps to a month", async () => {
    await initI18n("en");
    render(<Harness start={{ year: 2025, month: 12 }} />);
    await userEvent.click(
      screen.getByRole("button", { name: "Previous month" }),
    );
    expect(grid()).toHaveAccessibleName("November 2025");
    expect(
      screen.getByRole("button", { name: "Previous month" }),
    ).toBeDisabled();
    await userEvent.click(
      screen.getByRole("button", { name: /^November 2025/ }),
    );
    const picker = await screen.findByRole("dialog", {
      name: "Choose month and year",
    });
    await userEvent.click(
      within(picker).getByRole("button", { name: "December 2026" }),
    );
    expect(grid()).toHaveAccessibleName("December 2026");
    expect(screen.getByRole("button", { name: "Next month" })).toBeDisabled();
  });
});
