// @vitest-environment jsdom
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { DbContext } from "../db/context.ts";
import { DbProvider } from "../db/react/DbProvider.tsx";
import { addWorkout, testContext } from "../db/test/helpers.ts";
import en from "../i18n/en.json";
import { initI18n } from "../i18n/i18n.ts";
import { createAppRouter } from "../router.tsx";
import { stubViewport } from "../test/viewport.ts";

beforeAll(async () => {
  await initI18n("en");
});
afterEach(() => {
  vi.unstubAllGlobals();
});

async function renderAt(url: string, width: number, given?: DbContext) {
  stubViewport(width);
  const router = createAppRouter({
    history: createMemoryHistory({ initialEntries: [url] }),
  });
  const ctx = given ?? (await testContext());
  render(
    <DbProvider ctx={ctx}>
      <RouterProvider router={router} />
    </DbProvider>,
  );
  await screen.findByRole("navigation", { name: en.nav.label });
  return router;
}

function pageContent() {
  const page = screen.getByRole("main").querySelector(".page-content");
  if (!page) throw new Error("Missing page content");
  return page;
}

describe("AppShell", () => {
  it("phone renders the nav at the bottom", async () => {
    await renderAt("/workout", 390);
    expect(
      screen.getByRole("navigation", { name: en.nav.label }),
    ).toHaveAttribute("data-placement", "bottom");
  });

  it("tablet and desktop render a sidebar", async () => {
    await renderAt("/workout", 800);
    expect(
      screen.getByRole("navigation", { name: en.nav.label }),
    ).toHaveAttribute("data-placement", "side");
  });

  it("clicking History navigates and marks it current", async () => {
    const router = await renderAt("/workout", 390);
    await userEvent.click(screen.getByRole("link", { name: en.nav.history }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/history");
    });
    expect(screen.getByRole("link", { name: en.nav.history })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(await screen.findByText(en.history.empty.title)).toBeInTheDocument();
  });

  it("leaves edge gestures, short drags, scrolling and multitouch alone", async () => {
    const router = await renderAt("/workout", 390);
    const page = pageContent();
    const point = (clientX: number, clientY = 100) => ({ clientX, clientY });
    const navigate = vi.spyOn(router, "navigate");
    for (const [from, to] of [
      [point(window.innerWidth - 10), point(180)],
      [point(200), point(150)],
      [point(200), point(80, 205)],
      [point(120), point(250)],
    ]) {
      fireEvent.touchStart(page, { touches: [from] });
      fireEvent.touchEnd(page, { touches: [], changedTouches: [to] });
    }
    fireEvent.touchStart(page, { touches: [point(250)] });
    fireEvent.touchMove(page, { touches: [point(250, 160)] });
    fireEvent.touchEnd(page, { touches: [], changedTouches: [point(70)] });
    fireEvent.touchStart(page, { touches: [point(250), point(200)] });
    fireEvent.touchEnd(page, { touches: [], changedTouches: [point(70)] });
    expect(navigate).not.toHaveBeenCalled();
  });

  it("swipes in bottom tab order and stops at Settings", async () => {
    const router = await renderAt("/history", 390);
    const page = pageContent();
    const left = () => {
      fireEvent.touchStart(page, { touches: [{ clientX: 260, clientY: 100 }] });
      fireEvent.touchEnd(page, {
        touches: [],
        changedTouches: [{ clientX: 90, clientY: 120 }],
      });
    };
    left();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/exercises");
    });
    left();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/settings");
    });
    const navigate = vi.spyOn(router, "navigate");
    left();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("workout=open survives tab navigation", async () => {
    const ctx = await testContext();
    await addWorkout(ctx, { ended_at: null });
    const router = await renderAt("/workout?workout=open", 390, ctx);
    await userEvent.click(screen.getByRole("link", { name: en.nav.exercises }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/exercises");
    });
    expect(router.state.location.search).toEqual({ workout: "open" });
  });

  it("/ redirects to /workout", async () => {
    const router = await renderAt("/", 390);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/workout");
    });
  });

  it("content clears the device's top safe area (status bar, notch)", async () => {
    for (const width of [390, 800]) {
      await renderAt("/workout", width);
      expect(screen.getByRole("main").className).toContain(
        "mt-[env(safe-area-inset-top)]",
      );
      cleanup();
    }
  });
});
