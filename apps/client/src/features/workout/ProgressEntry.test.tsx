// @vitest-environment jsdom
import { SEED_EXERCISES } from "@reptile/exercise-data";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it } from "vitest";
import { seedExercises } from "../../db/seed.ts";
import {
  addSet,
  addWorkout,
  addWorkoutExercise,
  testContext,
} from "../../db/test/helpers.ts";
import en from "../../i18n/en.json";
import { initI18n } from "../../i18n/i18n.ts";
import { renderApp } from "../../test/renderApp.tsx";

beforeAll(async () => {
  await initI18n("en");
});

const BENCH_ID = SEED_EXERCISES.find((e) => e.slug === "barbell-bench-press")
  ?.id as string;

describe("Progress from the live workout", () => {
  it("minimizes the workout, opens progress; Back reopens the workout", async () => {
    const ctx = await testContext();
    await seedExercises(ctx, SEED_EXERCISES);
    const w = await addWorkout(ctx, {
      started_at: "2026-01-01T00:00:00.000Z",
      ended_at: null,
      local_date: "2026-01-01",
    });
    const we = await addWorkoutExercise(ctx, w.id, BENCH_ID);
    await addSet(ctx, we.id);
    await renderApp("/workout", { ctx });
    await userEvent.click(
      await screen.findByRole("button", { name: en.workout.open }),
    );
    const surface = await screen.findByRole("region", {
      name: en.workout.title,
    });
    await userEvent.click(
      within(surface).getByRole("button", {
        name: "Options for Barbell bench press",
      }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: en.progress.progress }),
    );
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Barbell bench press",
      }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.queryByRole("region", { name: en.workout.title }),
      ).toBeNull();
    });
    expect(
      screen.getByRole("button", { name: en.workout.open }),
    ).toBeInTheDocument();
    await userEvent.click(
      screen
        .getAllByRole("link", { name: /Exercises/ })
        .find((l) => l.closest("nav") === null) as HTMLElement,
    );
    expect(
      await screen.findByRole("region", { name: en.workout.title }),
    ).toBeInTheDocument();
  });
});
