// @vitest-environment jsdom
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { getActiveWorkout } from "../../db/queries.ts";
import { getRow } from "../../db/repository.ts";
import { setSetting } from "../../db/settings.ts";
import { testContext } from "../../db/test/helpers.ts";
import en from "../../i18n/en.json";
import { initI18n } from "../../i18n/i18n.ts";
import { controlledDb } from "../../test/controlledDb.ts";
import { renderApp } from "../../test/renderApp.tsx";

beforeAll(async () => {
  await initI18n("en");
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const surface = () => screen.queryByRole("region", { name: en.workout.title });
const bar = () => screen.queryByRole("button", { name: en.workout.open });

async function start() {
  await userEvent.click(
    await screen.findByRole("button", { name: en.workout.start }),
  );
  await screen.findByRole("region", { name: en.workout.title });
}

describe("active workout", () => {
  it("no active workout: shows Start, no bar", async () => {
    await renderApp("/workout");
    expect(
      await screen.findByRole("button", { name: en.workout.start }),
    ).toBeInTheDocument();
    expect(bar()).toBeNull();
    expect(surface()).toBeNull();
  });

  it("start opens the surface with a timer", async () => {
    const { router } = await renderApp("/workout");
    await start();
    expect(router.state.location.search).toEqual({ workout: "open" });
    expect(
      within(surface() as HTMLElement).getByRole("timer"),
    ).toHaveTextContent(/^\d+(:\d\d){1,2}$/);
  });

  it("back closes the surface to the minimized bar, tapping the bar reopens it", async () => {
    const { router } = await renderApp("/workout");
    await start();
    act(() => {
      router.history.back();
    });
    await waitFor(() => {
      expect(surface()).toBeNull();
    });
    expect(bar()).toBeInTheDocument();
    await userEvent.click(bar() as HTMLElement);
    expect(
      await screen.findByRole("region", { name: en.workout.title }),
    ).toBeInTheDocument();
  });

  it("minimize button closes the surface", async () => {
    const { router } = await renderApp("/workout");
    await start();
    await userEvent.click(
      screen.getByRole("button", { name: en.workout.minimize }),
    );
    await waitFor(() => {
      expect(surface()).toBeNull();
    });
    expect(router.state.location.search).toEqual({});
    expect(bar()).toBeInTheDocument();
  });

  it("finish opens the summary; Back returns to the empty state", async () => {
    const { router, ctx } = await renderApp("/workout");
    await start();
    const id = (await getActiveWorkout(ctx))?.id ?? "";
    await userEvent.click(
      screen.getByRole("button", { name: en.workout.finish }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/history/${id}`);
    });
    expect(bar()).toBeNull();
    expect(router.state.location.search).toEqual({});
    expect((await getRow(ctx, "workouts", id))?.ended_at).not.toBeNull();
    router.history.back();
    expect(
      await screen.findByRole("button", { name: en.workout.start }),
    ).toBeInTheDocument();
    expect(router.state.location.search).toEqual({});
  });

  it("discard asks for confirmation", async () => {
    const { ctx } = await renderApp("/workout");
    await start();
    await userEvent.click(
      screen.getByRole("button", { name: en.workout.discard }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: en.workout.discardConfirm.title,
    });
    await userEvent.click(
      within(dialog).getByRole("button", { name: en.common.cancel }),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(await getActiveWorkout(ctx)).not.toBeNull();

    await userEvent.click(
      screen.getByRole("button", { name: en.workout.discard }),
    );
    const again = await screen.findByRole("dialog");
    await userEvent.click(
      within(again).getByRole("button", {
        name: en.workout.discardConfirm.confirm,
      }),
    );
    expect(
      await screen.findByRole("button", { name: en.workout.start }),
    ).toBeInTheDocument();
    expect(await getActiveWorkout(ctx)).toBeNull();
  });

  it("discard leaves no extra history entry: Back goes to the page before", async () => {
    const { router } = await renderApp("/history");
    await act(() => router.navigate({ to: "/workout" }));
    await start();
    await userEvent.click(
      screen.getByRole("button", { name: en.workout.discard }),
    );
    await userEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: en.workout.discardConfirm.confirm,
      }),
    );
    await screen.findByRole("button", { name: en.workout.start });
    expect(router.state.location.pathname).toBe("/workout");
    act(() => {
      router.history.back();
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/history");
    });
  });

  it("finish leaves no extra history entry either", async () => {
    const { router } = await renderApp("/history");
    await act(() => router.navigate({ to: "/workout" }));
    await start();
    await userEvent.click(
      screen.getByRole("button", { name: en.workout.finish }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toMatch(/^\/history\/./);
    });
    act(() => {
      router.history.back();
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/workout");
    });
    act(() => {
      router.history.back();
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/history");
    });
  });

  it("Finish is disabled while it's finishing", async () => {
    const c = controlledDb(await testContext());
    await renderApp("/workout", { ctx: c.ctx });
    await start();
    c.hold();
    const finish = screen.getByRole("button", { name: en.workout.finish });
    await userEvent.click(finish);
    expect(finish).toBeDisabled();
    c.release();
    await waitFor(() => {
      expect(surface()).toBeNull();
    });
  });

  it("a failed read shows a load error with Try again, not Start", async () => {
    const c = controlledDb(await testContext());
    c.failWhen((sql) => sql.includes("ended_at IS NULL"));
    await renderApp("/workout", { ctx: c.ctx });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      en.loadError.body,
    );
    expect(screen.queryByRole("button", { name: en.workout.start })).toBeNull();
    c.failWhen(null);
    await userEvent.click(
      screen.getByRole("button", { name: en.common.retry }),
    );
    expect(
      await screen.findByRole("button", { name: en.workout.start }),
    ).toBeInTheDocument();
  });

  it("a stale workout=open whose re-check fails keeps quiet", async () => {
    const c = controlledDb(await testContext());
    let reads = 0;
    c.failWhen((sql) => sql.includes("ended_at IS NULL") && ++reads > 1);
    const { router } = await renderApp("/history?workout=open", { ctx: c.ctx });
    await waitFor(() => {
      expect(reads).toBeGreaterThan(1);
    });
    expect(router.state.location.pathname).toBe("/history");
    expect(surface()).toBeNull();
  });

  it("workout=open without an active workout is dropped in place", async () => {
    const { router } = await renderApp("/workout");
    await act(() =>
      router.navigate({ to: "/history", search: { workout: "open" } }),
    );
    await waitFor(() => {
      expect(router.state.location.search).toEqual({});
    });
    act(() => {
      router.history.back();
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/workout");
    });
  });

  it("workout=open without an active workout is dropped", async () => {
    const { router } = await renderApp("/history?workout=open");
    await waitFor(() => {
      expect(router.state.location.search).toEqual({});
    });
    expect(router.state.location.pathname).toBe("/history");
    expect(surface()).toBeNull();
  });

  it("Start is not offered while a workout is active", async () => {
    const { router } = await renderApp("/workout");
    await start();
    act(() => {
      router.history.back();
    });
    await waitFor(() => {
      expect(surface()).toBeNull();
    });
    expect(screen.queryByRole("button", { name: en.workout.start })).toBeNull();
    expect(
      screen.getByRole("button", { name: en.workout.resume }),
    ).toBeInTheDocument();
  });

  it("desktop shows the surface as a side panel next to the content", async () => {
    const ctx = await testContext();
    await renderApp("/workout", { width: 1280, ctx });
    await start();
    await userEvent.click(screen.getByRole("link", { name: en.nav.history }));
    expect(await screen.findByText(en.history.empty.title)).toBeInTheDocument();
    expect(surface()).toBeInTheDocument();
  });

  it("keeps the screen awake while a workout is active", async () => {
    const keepAwake = {
      keepAwake: vi.fn(() => Promise.resolve()),
      allowSleep: vi.fn(() => Promise.resolve()),
    };
    await renderApp("/workout", { keepAwake });
    await start();
    await waitFor(() => {
      expect(keepAwake.keepAwake).toHaveBeenCalled();
    });
    await userEvent.click(
      screen.getByRole("button", { name: en.workout.finish }),
    );
    await waitFor(() => {
      expect(keepAwake.allowSleep).toHaveBeenCalled();
    });
  });

  it("does not keep the screen awake when the setting is off", async () => {
    const ctx = await testContext();
    await setSetting(ctx, "keep_awake", false);
    const keepAwake = {
      keepAwake: vi.fn(() => Promise.resolve()),
      allowSleep: vi.fn(() => Promise.resolve()),
    };
    await renderApp("/workout", { ctx, keepAwake });
    await start();
    await new Promise((r) => setTimeout(r, 20));
    expect(keepAwake.keepAwake).not.toHaveBeenCalled();
  });
});
