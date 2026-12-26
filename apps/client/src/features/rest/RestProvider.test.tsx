// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DbContext } from "../../db/context.ts";
import { notifyDbChanged } from "../../db/react/changes.ts";
import { DbProvider } from "../../db/react/DbProvider.tsx";
import { setSetting } from "../../db/settings.ts";
import {
  addExercise,
  addSet,
  addWorkout,
  addWorkoutExercise,
  testContext,
} from "../../db/test/helpers.ts";
import { updateRow } from "../../db/repository.ts";
import en from "../../i18n/en.json";
import { initI18n } from "../../i18n/i18n.ts";
import type { Notifications } from "../../platform/notifications.ts";
import {
  PlatformProvider,
  silentPlatform,
} from "../../platform/PlatformContext.tsx";
import { deleteSet, removeExercise, undoDelete } from "../workout/actions.ts";
import { discardWorkout, finishWorkout } from "../workout/startWorkout.ts";
import { RestProvider, useRest } from "./RestProvider.tsx";
import { saveRest } from "./restStore.ts";
import { startRest } from "./restTimer.ts";

const T0 = new Date("2026-03-01T10:00:00.000Z");

function fakes(over: Partial<Notifications> = {}) {
  const notifications = {
    permission: vi.fn(() => Promise.resolve("granted" as const)),
    ensurePermission: vi.fn(() => Promise.resolve("granted" as const)),
    exactAllowed: vi.fn(() => Promise.resolve(true)),
    openExactSettings: vi.fn(() => Promise.resolve()),
    schedule: vi.fn(() => Promise.resolve()),
    cancel: vi.fn(() => Promise.resolve()),
    ...over,
  };
  const haptics = {
    tap: vi.fn(() => Promise.resolve()),
    alert: vi.fn(() => Promise.resolve()),
  };
  const sound = { play: vi.fn() };
  return {
    notifications,
    haptics,
    sound,
    liveRest: vi.fn<typeof silentPlatform.liveRest>(() => Promise.resolve()),
  };
}
type Fakes = ReturnType<typeof fakes>;

/** Shows the rest state and drives useRest() through buttons. */
function Harness({ workoutId, setId }: { workoutId: string; setId: string }) {
  const rest = useRest();
  return (
    <div>
      <p data-testid="state">
        {rest.state === null
          ? "none"
          : `${rest.state.setId} ${rest.state.endsAt}`}
      </p>
      <p data-testid="over">{String(rest.over)}</p>
      <p data-testid="recent">{rest.recent.join(",")}</p>
      <button
        type="button"
        onClick={() => {
          rest.start({
            workoutId,
            setId,
            exerciseName: "Bench",
            durationSec: 90,
            remember: true,
          });
        }}
      >
        start
      </button>
      <button
        type="button"
        onClick={() => {
          rest.adjust(15);
        }}
      >
        plus
      </button>
      <button
        type="button"
        onClick={() => {
          rest.adjust(-15);
        }}
      >
        minus
      </button>
      <button
        type="button"
        onClick={() => {
          rest.restart(180);
        }}
      >
        chip
      </button>
      <button
        type="button"
        onClick={() => {
          rest.skip();
        }}
      >
        skip
      </button>
      <button
        type="button"
        onClick={() => {
          rest.cancelFor(setId);
        }}
      >
        untick
      </button>
    </div>
  );
}

async function seed() {
  const ctx = await testContext();
  const ex = await addExercise(ctx);
  const w = await addWorkout(ctx, { ended_at: null });
  const we = await addWorkoutExercise(ctx, w.id, ex.id);
  const set = await addSet(ctx, we.id, { completed_at: T0.toISOString() });
  return { ctx, w, we, set };
}

function mount(
  ctx: DbContext,
  f: Fakes,
  ids: { workoutId: string; setId: string },
) {
  return render(
    <PlatformProvider value={{ ...silentPlatform, ...f }}>
      <DbProvider ctx={ctx}>
        <RestProvider>
          <Harness {...ids} />
        </RestProvider>
      </DbProvider>
    </PlatformProvider>,
  );
}

const text = (id: string) => screen.getByTestId(id).textContent;
const click = (name: string) => {
  fireEvent.click(screen.getByRole("button", { name }));
};
/** Moves the clock, then lets effects armed by the resulting renders run. */
const advance = async (ms: number) => {
  await act(() => vi.advanceTimersByTimeAsync(ms));
  await act(() => vi.advanceTimersByTimeAsync(0));
};

beforeEach(async () => {
  await initI18n("en");
  localStorage.clear();
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(T0);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  setVisibility("visible", false);
});

/** Pretends the page went to the background (or came back). */
function setVisibility(v: "visible" | "hidden", dispatch = true) {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => v,
  });
  if (dispatch) document.dispatchEvent(new Event("visibilitychange"));
}

describe("RestProvider", () => {
  it("mirrors only the active deadline on the lock screen, including after reload", async () => {
    const { ctx, w, set } = await seed();
    const f = fakes();
    const ids = { workoutId: w.id, setId: set.id };
    const app = mount(ctx, f, ids);
    click("start");
    const check = async () => {
      const endsAt = Date.parse(text("state").split(" ")[1] ?? "");
      await waitFor(() => {
        expect(f.liveRest).toHaveBeenLastCalledWith({
          endsAt,
          title: en.settings.rest.title,
          finished: en.rest.notification.title,
        });
      });
    };
    await check();
    click("plus");
    await check();
    click("chip");
    await check();
    app.unmount();
    f.liveRest.mockClear();
    mount(ctx, f, ids);
    await check();
    click("untick");
    expect(f.liveRest).toHaveBeenLastCalledWith(null);
  });

  it("clears the countdown at background expiry without withdrawing the end alert", async () => {
    const { ctx, w, set } = await seed();
    const f = fakes();
    mount(ctx, f, { workoutId: w.id, setId: set.id });
    click("start");
    await waitFor(() => {
      expect(f.liveRest).toHaveBeenCalledWith(
        expect.objectContaining({ title: en.settings.rest.title }),
      );
    });
    act(() => {
      setVisibility("hidden");
    });
    await advance(92000);
    expect(f.liveRest).toHaveBeenLastCalledWith(null);
    expect(f.notifications.cancel).not.toHaveBeenCalled();
  });

  it("start persists, asks permission and schedules the notification", async () => {
    const { ctx, w, set } = await seed();
    const f = fakes();
    mount(ctx, f, { workoutId: w.id, setId: set.id });
    click("start");
    expect(text("state")).toBe(`${set.id} 2026-03-01T10:01:30.000Z`);
    await waitFor(() => {
      expect(f.notifications.schedule).toHaveBeenCalledWith(
        new Date("2026-03-01T10:01:30.000Z"),
        en.rest.notification.title,
        "Bench: next set",
      );
    });
    expect(f.notifications.ensurePermission).toHaveBeenCalledTimes(1);
    expect(JSON.parse(localStorage.getItem("reptile.rest") ?? "{}")).toEqual(
      expect.objectContaining({ setId: set.id, notified: true }),
    );
    expect(text("recent")).toBe("90");
  });

  it("no permission: nothing scheduled, the rest still runs", async () => {
    const { ctx, w, set } = await seed();
    const f = fakes({
      ensurePermission: vi.fn(() => Promise.resolve("denied" as const)),
    });
    mount(ctx, f, { workoutId: w.id, setId: set.id });
    click("start");
    await waitFor(() => {
      expect(f.notifications.ensurePermission).toHaveBeenCalled();
    });
    await advance(10);
    expect(f.notifications.schedule).not.toHaveBeenCalled();
    expect(f.liveRest.mock.calls.every(([timer]) => timer === null)).toBe(true);
    expect(text("state")).not.toBe("none");
  });

  it("adjust and restart reschedule; ±15 adds no chip, a chip does", async () => {
    const { ctx, w, set } = await seed();
    const f = fakes();
    mount(ctx, f, { workoutId: w.id, setId: set.id });
    click("start");
    await waitFor(() => {
      expect(f.notifications.schedule).toHaveBeenCalledTimes(1);
    });
    click("plus");
    expect(text("state")).toBe(`${set.id} 2026-03-01T10:01:45.000Z`);
    await waitFor(() => {
      expect(f.notifications.schedule).toHaveBeenLastCalledWith(
        new Date("2026-03-01T10:01:45.000Z"),
        expect.any(String),
        expect.any(String),
      );
    });
    expect(text("recent")).toBe("90");
    click("chip");
    await waitFor(() => {
      expect(f.notifications.schedule).toHaveBeenCalledTimes(3);
    });
    // A chip counts as using that length.
    expect(text("recent")).toBe("180,90");
  });

  it("skip cancels and forgets", async () => {
    const { ctx, w, set } = await seed();
    const f = fakes();
    mount(ctx, f, { workoutId: w.id, setId: set.id });
    click("start");
    click("skip");
    expect(text("state")).toBe("none");
    expect(localStorage.getItem("reptile.rest")).toBeNull();
    await waitFor(() => {
      expect(f.notifications.cancel).toHaveBeenCalled();
    });
    // The cancel ran after the schedule, never before it.
    const lastSchedule = Math.max(
      0,
      ...vi.mocked(f.notifications.schedule).mock.invocationCallOrder,
    );
    expect(
      Math.max(...vi.mocked(f.notifications.cancel).mock.invocationCallOrder),
    ).toBeGreaterThan(lastSchedule);
  });

  it("ends in the app: vibration, cancel, 'over' for 10 s", async () => {
    const { ctx, w, set } = await seed();
    const f = fakes();
    mount(ctx, f, { workoutId: w.id, setId: set.id });
    click("start");
    await advance(90_000);
    expect(text("over")).toBe("true");
    expect(text("state")).toBe("none");
    expect(f.haptics.alert).toHaveBeenCalledTimes(1);
    expect(f.sound.play).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(f.notifications.cancel).toHaveBeenCalled();
    });
    await advance(10_000);
    expect(text("over")).toBe("false");
  });

  it("the switches gate vibration and sound", async () => {
    const { ctx, w, set } = await seed();
    await setSetting(ctx, "rest_vibration", false);
    await setSetting(ctx, "rest_sound", true);
    const f = fakes();
    mount(ctx, f, { workoutId: w.id, setId: set.id });
    await advance(10);
    click("start");
    await advance(90_000);
    expect(f.haptics.alert).not.toHaveBeenCalled();
    expect(f.sound.play).toHaveBeenCalledTimes(1);
  });

  it("minus past zero ends once", async () => {
    const { ctx, w, set } = await seed();
    const f = fakes();
    mount(ctx, f, { workoutId: w.id, setId: set.id });
    click("start");
    await advance(80_000);
    click("minus");
    click("minus");
    await advance(10);
    expect(text("over")).toBe("true");
    expect(f.haptics.alert).toHaveBeenCalledTimes(1);
  });

  it("untick of the resting set cancels it", async () => {
    const { ctx, w, set } = await seed();
    const f = fakes();
    mount(ctx, f, { workoutId: w.id, setId: set.id });
    click("start");
    click("untick");
    expect(text("state")).toBe("none");
    await advance(90_000);
    expect(f.haptics.alert).not.toHaveBeenCalled();
  });

  it.each([
    ["finishing", (ctx: DbContext, ids: Ids) => finishWorkout(ctx, ids.w)],
    ["discarding", (ctx: DbContext, ids: Ids) => discardWorkout(ctx, ids.w)],
    ["deleting the set", (ctx: DbContext, ids: Ids) => deleteSet(ctx, ids.s)],
    [
      "removing the exercise",
      (ctx: DbContext, ids: Ids) => removeExercise(ctx, ids.we),
    ],
  ])("%s the workout's set cancels the rest", async (_, change) => {
    const { ctx, w, we, set } = await seed();
    const f = fakes();
    mount(ctx, f, { workoutId: w.id, setId: set.id });
    click("start");
    await advance(10);
    await act(async () => {
      await change(ctx, { w: w.id, we: we.id, s: set.id });
      notifyDbChanged();
    });
    await waitFor(() => {
      expect(text("state")).toBe("none");
      expect(f.notifications.cancel).toHaveBeenCalled();
    });
    expect(localStorage.getItem("reptile.rest")).toBeNull();
    await advance(90_000);
    expect(f.haptics.alert).not.toHaveBeenCalled();
    expect(text("over")).toBe("false");
  });

  it("undoing the delete doesn't bring back a dead rest", async () => {
    const { ctx, w, set } = await seed();
    const f = fakes();
    mount(ctx, f, { workoutId: w.id, setId: set.id });
    click("start");
    await advance(10);
    await act(async () => {
      await deleteSet(ctx, set.id);
      notifyDbChanged();
    });
    await waitFor(() => {
      expect(text("state")).toBe("none");
    });
    await act(async () => {
      await undoDelete(ctx, "sets", set.id);
      notifyDbChanged();
    });
    await advance(10);
    expect(text("state")).toBe("none");
  });

  it("an adjust that ends the rest never schedules a notification for a past time", async () => {
    const { ctx, w, set } = await seed();
    const f = fakes();
    mount(ctx, f, { workoutId: w.id, setId: set.id });
    click("start");
    await waitFor(() => {
      expect(f.notifications.schedule).toHaveBeenCalledTimes(1);
    });
    await advance(80_000);
    click("minus");
    click("minus");
    await advance(100);
    expect(f.notifications.schedule).toHaveBeenCalledTimes(1);
    expect(f.haptics.alert).toHaveBeenCalledTimes(1);
  });

  it("while the app is open, the system notification is cancelled just before the end", async () => {
    const { ctx, w, set } = await seed();
    const f = fakes();
    mount(ctx, f, { workoutId: w.id, setId: set.id });
    click("start");
    await waitFor(() => {
      expect(f.notifications.schedule).toHaveBeenCalledTimes(1);
    });
    expect(f.notifications.cancel).not.toHaveBeenCalled();
    await advance(88_600);
    expect(f.notifications.cancel).toHaveBeenCalled();
    expect(f.haptics.alert).not.toHaveBeenCalled();
    expect(text("state")).not.toBe("none");
  });

  it("leaving the app before the end puts the notification back", async () => {
    const { ctx, w, set } = await seed();
    const f = fakes();
    mount(ctx, f, { workoutId: w.id, setId: set.id });
    click("start");
    await waitFor(() => {
      expect(f.notifications.schedule).toHaveBeenCalledTimes(1);
    });
    await advance(30_000);
    act(() => {
      setVisibility("hidden");
    });
    await waitFor(() => {
      expect(f.notifications.schedule).toHaveBeenCalledTimes(2);
    });
    expect(f.notifications.schedule).toHaveBeenLastCalledWith(
      new Date("2026-03-01T10:01:30.000Z"),
      expect.any(String),
      expect.any(String),
    );
  });

  it("leaving in the last moment still gets the notification", async () => {
    const { ctx, w, set } = await seed();
    const f = fakes();
    mount(ctx, f, { workoutId: w.id, setId: set.id });
    click("start");
    await waitFor(() => {
      expect(f.notifications.schedule).toHaveBeenCalledTimes(1);
    });
    await advance(88_800);
    expect(f.notifications.cancel).toHaveBeenCalled();
    act(() => {
      setVisibility("hidden");
    });
    await waitFor(() => {
      expect(f.notifications.schedule).toHaveBeenCalledTimes(2);
    });
  });

  it("without a notification, an end while away shows 'Rest over' on return", async () => {
    const { ctx, w, set } = await seed();
    const f = fakes({
      ensurePermission: vi.fn(() => Promise.resolve("denied" as const)),
    });
    mount(ctx, f, { workoutId: w.id, setId: set.id });
    click("start");
    act(() => {
      setVisibility("hidden");
    });
    await advance(150_000);
    expect(text("state")).toBe("none");
    expect(text("over")).toBe("false");
    act(() => {
      setVisibility("visible");
    });
    expect(text("over")).toBe("true");
    expect(f.haptics.alert).not.toHaveBeenCalled();
    await advance(10_000);
    expect(text("over")).toBe("false");
  });

  it("'Rest over' is announced wherever you are in the app", async () => {
    const { ctx, w, set } = await seed();
    const f = fakes();
    mount(ctx, f, { workoutId: w.id, setId: set.id });
    click("start");
    await advance(90_000);
    expect(screen.getByRole("status").textContent).toBe(en.rest.over);
    await advance(10_000);
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("a chip tapped during the first permission prompt still gets the notification", async () => {
    const { ctx, w, set } = await seed();
    let grant: (v: "granted") => void = () => undefined;
    const f = fakes({
      ensurePermission: vi.fn(
        () =>
          new Promise<"granted" | "denied">((resolve) => {
            grant = resolve;
          }),
      ),
    });
    mount(ctx, f, { workoutId: w.id, setId: set.id });
    click("start");
    await waitFor(() => {
      expect(f.notifications.ensurePermission).toHaveBeenCalled();
    });
    click("chip");
    const endsAt = new Date(text("state").split(" ")[1] ?? "");
    act(() => {
      grant("granted");
    });
    await waitFor(() => {
      expect(f.notifications.schedule).toHaveBeenLastCalledWith(
        endsAt,
        expect.any(String),
        expect.any(String),
      );
    });
    await advance(10);
    click("plus");
    await waitFor(() => {
      expect(f.notifications.schedule).toHaveBeenLastCalledWith(
        new Date(endsAt.getTime() + 15_000),
        expect.any(String),
        expect.any(String),
      );
    });
  });

  it("restores a running rest after a reload", async () => {
    const { ctx, w, set } = await seed();
    const f = fakes();
    const first = mount(ctx, f, { workoutId: w.id, setId: set.id });
    click("start");
    await waitFor(() => {
      expect(f.notifications.schedule).toHaveBeenCalledTimes(1);
    });
    first.unmount();
    await advance(30_000);
    const g = fakes();
    mount(ctx, g, { workoutId: w.id, setId: set.id });
    expect(text("state")).toBe(`${set.id} 2026-03-01T10:01:30.000Z`);
    await advance(10);
    expect(g.notifications.schedule).not.toHaveBeenCalled();
    await advance(60_000);
    expect(g.haptics.alert).toHaveBeenCalledTimes(1);
  });

  it.each([
    [true, "false"],
    [false, "true"],
  ])(
    "ended while away (notified %s): no buzz; 'over' shows only without a notification",
    async (notified, over) => {
      const { ctx, w, set } = await seed();
      saveRest(localStorage, {
        ...startRest(
          {
            workoutId: w.id,
            setId: set.id,
            exerciseName: "B",
            durationSec: 60,
          },
          new Date(T0.getTime() - 120_000),
        ),
        notified,
      });
      const f = fakes();
      mount(ctx, f, { workoutId: w.id, setId: set.id });
      await advance(10);
      expect(text("state")).toBe("none");
      expect(text("over")).toBe(over);
      expect(f.haptics.alert).not.toHaveBeenCalled();
      expect(f.sound.play).not.toHaveBeenCalled();
      expect(localStorage.getItem("reptile.rest")).toBeNull();
      await advance(10_000);
      expect(text("over")).toBe("false");
    },
  );

  it("asks once for exact alarms when they're off", async () => {
    const { ctx, w, set } = await seed();
    const f = fakes({ exactAllowed: vi.fn(() => Promise.resolve(false)) });
    mount(ctx, f, { workoutId: w.id, setId: set.id });
    click("start");
    const dialog = await screen.findByRole("dialog", {
      name: en.rest.exact.title,
    });
    fireEvent.click(screen.getByRole("button", { name: en.rest.exact.open }));
    expect(f.notifications.openExactSettings).toHaveBeenCalledTimes(1);
    expect(dialog.isConnected).toBe(false);
    click("skip");
    click("start");
    await advance(10);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("never asks when exact alarms are allowed (iOS, web)", async () => {
    const { ctx, w, set } = await seed();
    const f = fakes();
    mount(ctx, f, { workoutId: w.id, setId: set.id });
    click("start");
    await advance(10);
    await waitFor(() => {
      expect(f.notifications.schedule).toHaveBeenCalled();
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("an ended rest of a workout finished elsewhere shows no 'Rest over' on load", async () => {
    const { ctx, w, set } = await seed();
    await updateRow(ctx, "workouts", w.id, { ended_at: T0.toISOString() });
    saveRest(localStorage, {
      ...startRest(
        { workoutId: w.id, setId: set.id, exerciseName: "B", durationSec: 60 },
        new Date(T0.getTime() - 120_000),
      ),
      notified: false,
    });
    const f = fakes();
    mount(ctx, f, { workoutId: w.id, setId: set.id });
    for (let i = 0; i < 5; i++) {
      await advance(5);
      expect(text("over")).toBe("false");
    }
    await waitFor(() => {
      expect(text("state")).toBe("none");
    });
    expect(text("over")).toBe("false");
    expect(localStorage.getItem("reptile.rest")).toBeNull();
  });

  it("a rest of a workout that has already ended is dropped on load", async () => {
    const { ctx, w, set } = await seed();
    await updateRow(ctx, "workouts", w.id, { ended_at: T0.toISOString() });
    saveRest(
      localStorage,
      startRest(
        { workoutId: w.id, setId: set.id, exerciseName: "B", durationSec: 60 },
        T0,
      ),
    );
    const f = fakes();
    mount(ctx, f, { workoutId: w.id, setId: set.id });
    await waitFor(() => {
      expect(text("state")).toBe("none");
      expect(f.notifications.cancel).toHaveBeenCalled();
    });
  });
});

type Ids = { w: string; we: string; s: string };
