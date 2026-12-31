// @vitest-environment jsdom
import { CATALOG } from "@reptile/exercise-data";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { DbContext } from "../../db/context.ts";
import { getActiveWorkout } from "../../db/queries.ts";
import { listRows } from "../../db/repository.ts";
import { syncCatalog } from "../../db/catalogSync.ts";
import { testContext } from "../../db/test/helpers.ts";
import en from "../../i18n/en.json";
import { initI18n } from "../../i18n/i18n.ts";
import { renderApp } from "../../test/renderApp.tsx";
import { startEmptyWorkout } from "../workout/startWorkout.ts";
import { addRoutineExercises, createRoutine } from "./actions.ts";

beforeAll(async () => {
  await initI18n("en");
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const BENCH = CATALOG.find((e) => e.slug === "barbell-bench-press")
  ?.id as string;
const OHP = CATALOG.find((e) => e.slug === "overhead-press")?.id as string;

async function seeded(): Promise<DbContext> {
  const ctx = await testContext();
  await syncCatalog(ctx);
  return ctx;
}

async function withPush(ctx: DbContext) {
  const r = await createRoutine(ctx, "Push");
  await addRoutineExercises(ctx, r.id, [BENCH, OHP]);
  return r;
}

const routinesRegion = () =>
  screen.findByRole("region", { name: en.routines.title });

describe("Workout tab routines", () => {
  it("offers empty start, copy and an empty routine list with a plan prompt", async () => {
    await renderApp("/workout", { ctx: await seeded() });
    expect(
      await screen.findByRole("button", { name: en.workout.start }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: en.workout.copy.button }),
    ).toHaveAttribute("href", "/workout/copy");
    const region = await routinesRegion();
    expect(
      within(region).getByRole("button", { name: en.routines.new }),
    ).toBeInTheDocument();
    await userEvent.click(
      within(region).getByRole("button", { name: en.routines.emptyPrompt }),
    );
    expect(
      await screen.findByRole("dialog", { name: en.routines.sheet.title }),
    ).toBeInTheDocument();
  });

  it("the sheet offers Blank and all starter plans", async () => {
    const ctx = await seeded();
    await renderApp("/workout", { ctx });
    await userEvent.click(
      within(await routinesRegion()).getByRole("button", {
        name: en.routines.new,
      }),
    );
    const sheet = await screen.findByRole("dialog", {
      name: en.routines.sheet.title,
    });
    const options = within(sheet).getAllByRole("button");
    expect(options).toHaveLength(10);
    expect(options[0]).toHaveTextContent("Blank");
    expect(options[8]).toHaveTextContent("Arnold Split");
    expect(options[8]).toHaveTextContent("6 sessions/week");
    const preview = within(sheet).getAllByText("Session preview")[7];
    if (!preview) throw Error("Missing Arnold preview");
    await userEvent.click(preview);
    const session = within(sheet).getByText("Chest & back").closest("li");
    if (!session) throw Error("Missing chest and back session");
    expect(session).toBeVisible();
    const map = await within(session).findByRole("img");
    expect(map.querySelector('[data-muscle="chest"]')).toHaveClass(
      "fill-muscle-primary",
    );
    expect(map.querySelector(".fill-muscle-secondary")).toBeTruthy();
    expect(session).toHaveTextContent(/Primary muscles · Chest/);
    expect(await listRows(ctx, "plans")).toHaveLength(0);
  });

  it("a plan adds its routines, with an undo", async () => {
    const ctx = await seeded();
    await renderApp("/workout", { ctx });
    await userEvent.click(
      within(await routinesRegion()).getByRole("button", {
        name: en.routines.new,
      }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: /^Push \/ Pull \/ Legs/ }),
    );
    const region = await routinesRegion();
    await within(region).findByRole("button", { name: "Start Legs" });
    expect(
      within(region)
        .getAllByRole("link")
        .map((l) => l.textContent),
    ).toEqual([
      expect.stringMatching(
        /^Push.*Barbell Bench Press, Barbell Overhead Press/,
      ),
      expect.stringMatching(/^Pull/),
      expect.stringMatching(/^Legs/),
    ]);
    expect(
      await within(region).findByRole("button", {
        name: en.routines.starters.pushPullLegs,
        pressed: true,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("3 routines added")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /undo/i }));
    await waitFor(() => {
      expect(within(region).queryAllByRole("link")).toHaveLength(0);
    });
    expect(await listRows(ctx, "plans")).toHaveLength(0);
    expect(await listRows(ctx, "plan_routines")).toHaveLength(0);
    expect(await listRows(ctx, "routines")).toHaveLength(0);
  });

  it("the page undo region has its own name", async () => {
    await renderApp("/workout", { ctx: await seeded() });
    await routinesRegion();
    expect(
      screen.getByRole("status", { name: en.log.undoRegionPage }),
    ).toBeEmptyDOMElement();
    expect(en.log.undoRegionPage).not.toBe(en.log.undoRegion);
  });

  it("Undo still works while another action is running", async () => {
    const ctx = await seeded();
    await renderApp("/workout", { ctx });
    await userEvent.click(
      within(await routinesRegion()).getByRole("button", {
        name: en.routines.new,
      }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: /^Push \/ Pull \/ Legs/ }),
    );
    const region = await routinesRegion();
    const start = await within(region).findByRole("button", {
      name: "Start Legs",
    });
    // Start is still saving when Undo is tapped.
    fireEvent.click(start);
    fireEvent.click(screen.getByRole("button", { name: /undo/i }));
    await waitFor(async () => {
      expect(await listRows(ctx, "routines")).toHaveLength(0);
    });
  });

  it("Blank asks for a name, then opens the editor", async () => {
    const ctx = await seeded();
    const { router } = await renderApp("/workout", { ctx });
    await userEvent.click(
      within(await routinesRegion()).getByRole("button", {
        name: en.routines.new,
      }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: /^Blank/ }),
    );
    const name = screen.getByRole("textbox", {
      name: en.routines.renameLabel,
    });
    expect(name).toHaveValue(en.routines.defaultName);
    await userEvent.clear(name);
    const save = screen.getByRole("button", { name: en.common.save });
    expect(save).toBeDisabled();
    await userEvent.type(name, "  Arms ");
    await userEvent.click(save);
    const [r] = await listRows(ctx, "routines");
    expect(r?.name).toBe("Arms");
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        `/workout/routines/${r?.id ?? ""}`,
      );
    });
  });

  it("Start opens a workout filled from the routine, titled with its name", async () => {
    const ctx = await seeded();
    await withPush(ctx);
    await renderApp("/workout", { ctx });
    await userEvent.click(
      await screen.findByRole("button", { name: "Start Push" }),
    );
    const surface = await screen.findByRole("region", {
      name: en.workout.title,
    });
    expect(
      within(surface).getByRole("heading", { name: "Push" }),
    ).toBeInTheDocument();
    expect(
      await within(surface).findAllByRole("button", {
        name: /^Options for /,
      }),
    ).toHaveLength(2);
    const w = await getActiveWorkout(ctx);
    expect(w?.title).toBe("Push");
  });

  it("Start is disabled while pending: a double click starts one workout", async () => {
    const ctx = await seeded();
    await withPush(ctx);
    await renderApp("/workout", { ctx });
    const start = await screen.findByRole("button", { name: "Start Push" });
    await userEvent.dblClick(start);
    await screen.findByRole("region", { name: en.workout.title });
    expect(
      await ctx.db.all("SELECT id FROM workouts WHERE deleted_at IS NULL"),
    ).toHaveLength(1);
  });

  it("with a workout running: no start controls, routines still editable, title shown", async () => {
    const ctx = await seeded();
    const r = await withPush(ctx);
    await startEmptyWorkout(ctx, new Date(), "Europe/Rome");
    await ctx.db.run("UPDATE workouts SET title = 'Leg day'");
    await renderApp("/workout", { ctx });
    const resume = await screen.findByRole("button", {
      name: en.workout.resume,
    });
    expect(resume).toHaveTextContent("Leg day");
    expect(screen.queryByRole("button", { name: en.workout.start })).toBeNull();
    expect(
      screen.queryByRole("link", { name: en.workout.copy.button }),
    ).toBeNull();
    const region = await routinesRegion();
    expect(
      within(region).queryByRole("button", { name: "Start Push" }),
    ).toBeNull();
    expect(within(region).getByRole("link", { name: /^Push/ })).toHaveAttribute(
      "href",
      `/workout/routines/${r.id}`,
    );
  });

  it("the minimized bar shows the workout's title", async () => {
    const ctx = await seeded();
    await startEmptyWorkout(ctx, new Date(), "Europe/Rome");
    await ctx.db.run("UPDATE workouts SET title = 'Leg day'");
    await renderApp("/history", { ctx });
    expect(
      await screen.findByRole("button", { name: en.workout.open }),
    ).toHaveTextContent("Leg day");
  });
});
