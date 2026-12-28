// @vitest-environment jsdom
import { SEEDS_BY_ID } from "@reptile/exercise-data";
import type { Exercise } from "@reptile/shared";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState, type ReactNode } from "react";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { ScrollParentProvider } from "../../components/ScrollParent.tsx";
import { initI18n } from "../../i18n/i18n.ts";
import { ExerciseList } from "./ExerciseList.tsx";

const NOW = "2026-01-01T00:00:00.000Z";
const rows: Exercise[] = Array.from(SEEDS_BY_ID.values())
  .slice(0, 1200)
  .map((e) => ({
    id: e.id,
    created_at: NOW,
    updated_at: NOW,
    deleted_at: null,
    user_id: null,
    name: e.names.en,
    aliases: [],
    equipment: e.equipment,
    primary_muscles: e.primary,
    secondary_muscles: e.secondary,
    is_custom: false,
    default_rest_sec: e.defaultRestSec,
    unit_override: null,
    image_key: null,
    source: "seed",
    bar_weight_value: null,
    bar_weight_unit: null,
  }));
const ROW = 64;

function Scroller({ children }: { children: ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  return (
    <div ref={setEl} data-testid="scroller">
      <ScrollParentProvider value={el}>{children}</ScrollParentProvider>
    </div>
  );
}

beforeAll(async () => {
  await initI18n("en");
});
beforeEach(() => {
  // A phone-sized viewport with 64 px rows.
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(ROW);
  // Content height, as a browser reports it once the list has laid out.
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(
    function (this: HTMLElement) {
      const content = this.querySelector("ul");
      return content === null ? 0 : parseFloat(content.style.height || "0");
    },
  );
  // jsdom has no scrolling: scrollTo just moves scrollTop.
  Object.defineProperty(Element.prototype, "scrollTo", {
    configurable: true,
    value: function (this: Element, o: ScrollToOptions) {
      // Like a browser: never past the content.
      const content = this.querySelector("ul") as HTMLElement | null;
      const max = Math.max(
        (content === null ? 0 : parseFloat(content.style.height || "0")) - 600,
        0,
      );
      this.scrollTop = Math.min(o.top ?? this.scrollTop, max);
      this.dispatchEvent(new Event("scroll"));
    },
  });
});
afterEach(() => {
  vi.restoreAllMocks();
});

const scrollTo = (top: number) => {
  const el = screen.getByTestId("scroller");
  act(() => {
    el.scrollTop = top;
    el.dispatchEvent(new Event("scroll"));
  });
};

describe("ExerciseList (virtualized)", () => {
  it("renders only a window of a long list, with its position announced", () => {
    render(
      <Scroller>
        <ExerciseList exercises={rows} lang="en" onSelect={vi.fn()} label="L" />
      </Scroller>,
    );
    const items = within(screen.getByRole("list", { name: "L" })).getAllByRole(
      "listitem",
    );
    expect(items.length).toBeGreaterThan(5);
    expect(items.length).toBeLessThan(60);
    expect(items[0]).toHaveAttribute("aria-posinset", "1");
    expect(items[0]).toHaveAttribute("aria-setsize", "1200");
  });

  it("a row tapped after scrolling far selects that exercise", async () => {
    const onSelect = vi.fn<(e: Exercise) => void>();
    render(
      <Scroller>
        <ExerciseList
          exercises={rows}
          lang="en"
          onSelect={onSelect}
          label="L"
        />
      </Scroller>,
    );
    scrollTo(800 * ROW);
    const target = rows[800] as Exercise;
    const row = await screen.findByRole("button", { name: target.name });
    expect(row.closest("li")).toHaveAttribute("aria-posinset", "801");
    await userEvent.click(row);
    expect(onSelect).toHaveBeenCalledWith(target);
  });

  it("a new result list starts at the top", async () => {
    const { rerender } = render(
      <Scroller>
        <ExerciseList exercises={rows} lang="en" onSelect={vi.fn()} label="L" />
      </Scroller>,
    );
    scrollTo(500 * ROW);
    const fewer = rows.slice(0, 900);
    rerender(
      <Scroller>
        <ExerciseList
          exercises={fewer}
          lang="en"
          onSelect={vi.fn()}
          label="L"
        />
      </Scroller>,
    );
    expect(screen.getByTestId("scroller").scrollTop).toBe(0);
    expect(
      await screen.findByRole("button", { name: (fewer[0] as Exercise).name }),
    ).toBeTruthy();
  });

  it("with a restore key, a remount comes back to the same place", async () => {
    const list = (
      <Scroller>
        <ExerciseList
          exercises={rows}
          lang="en"
          onSelect={() => undefined}
          label="L"
          restoreKey="test"
        />
      </Scroller>
    );
    const first = render(list);
    scrollTo(300 * ROW);
    first.unmount();
    render(list);
    expect(screen.getByTestId("scroller").scrollTop).toBe(300 * ROW);
    expect(
      await screen.findByRole("button", { name: (rows[300] as Exercise).name }),
    ).toBeTruthy();
  });

  it("restores the place when the rows arrive after mounting", async () => {
    const list = (items: Exercise[]) => (
      <Scroller>
        <ExerciseList
          exercises={items}
          lang="en"
          onSelect={() => undefined}
          label="L"
          restoreKey="async"
        />
      </Scroller>
    );
    const first = render(list(rows));
    scrollTo(300 * ROW);
    first.unmount();
    const second = render(list([]));
    second.rerender(list(rows));
    await waitFor(() => {
      expect(screen.getByTestId("scroller").scrollTop).toBe(300 * ROW);
    });
    expect(
      await screen.findByRole("button", { name: (rows[300] as Exercise).name }),
    ).toBeTruthy();
  });

  it("re-measures when content above the list changes height", async () => {
    // Only observers watching something other than the list itself.
    const observers: ((entries: unknown[]) => void)[] = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        cb: (entries: unknown[]) => void;
        constructor(cb: (entries: unknown[]) => void) {
          this.cb = cb;
        }
        observe(el: Element) {
          if (el.tagName !== "UL" && el.tagName !== "LI")
            observers.push(this.cb);
        }
        unobserve() {}
        disconnect() {}
      },
    );
    let top = 0;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
      function (this: HTMLElement) {
        const t = this.tagName === "UL" ? top : 0;
        return {
          top: t,
          left: 0,
          right: 360,
          bottom: t,
          width: 360,
          height: 0,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        };
      },
    );
    render(
      <Scroller>
        <div>banner</div>
        <ExerciseList exercises={rows} lang="en" onSelect={vi.fn()} label="L" />
      </Scroller>,
    );
    // The banner above grows by 100 rows' height; the list itself keeps its size.
    top = 100 * ROW;
    act(() => {
      for (const cb of observers) cb([]);
    });
    scrollTo(100 * ROW + 300 * ROW);
    expect(
      await screen.findByRole("button", { name: (rows[300] as Exercise).name }),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: (rows[400] as Exercise).name }),
    ).toBeNull();
    vi.unstubAllGlobals();
  });
});
