// @vitest-environment jsdom
import { CATALOG, isLoggable } from "@reptile/exercise-data";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { syncCatalog } from "../../db/catalogSync.ts";
import { DbProvider } from "../../db/react/DbProvider.tsx";
import {
  addExercise,
  addWorkout,
  addWorkoutExercise,
  testContext,
} from "../../db/test/helpers.ts";
import { isVisibleExercise, useExercises } from "./useExercises.ts";

const timed = CATALOG.find((e) => e.tracking === "duration");
const lifted = CATALOG.find((e) => e.tracking === "weight_reps");
if (timed === undefined || lifted === undefined) throw new Error("catalog");

describe("isVisibleExercise", () => {
  it("shows loggable library exercises and custom ones", () => {
    expect(isVisibleExercise({ id: lifted.id, is_custom: false })).toBe(true);
    expect(isVisibleExercise({ id: timed.id, is_custom: false })).toBe(false);
    expect(
      isVisibleExercise({
        id: "0190f0c0-0000-7000-8000-00000000abcd",
        is_custom: false,
      }),
    ).toBe(false);
    expect(
      isVisibleExercise({
        id: "0190f0c0-0000-7000-8000-00000000abcd",
        is_custom: true,
      }),
    ).toBe(true);
  });
});

describe("useExercises", () => {
  it("hides timed and retired library rows, keeps custom ones", async () => {
    const ctx = await testContext();
    await syncCatalog(ctx);
    const retired = await addExercise(ctx, { name: "Retired", source: "seed" });
    const mine = await addExercise(ctx, {
      name: "Mine",
      is_custom: true,
      source: "user",
    });
    const { result } = renderHook(() => useExercises(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <DbProvider ctx={ctx}>{children}</DbProvider>
      ),
    });
    await waitFor(() => {
      expect(result.current.data).toBeDefined();
    });
    const ids = new Set(result.current.data?.map((e) => e.id));
    expect(ids.has(lifted.id)).toBe(true);
    expect(ids.has(timed.id)).toBe(false);
    expect(ids.has(retired.id)).toBe(false);
    expect(ids.has(mine.id)).toBe(true);
    expect(ids.size).toBe(
      CATALOG.filter((e) => isLoggable(e.tracking)).length + 1,
    );
  });

  it("keeps a retired library exercise that history uses", async () => {
    const ctx = await testContext();
    await syncCatalog(ctx);
    const used = await addExercise(ctx, { name: "Used", source: "seed" });
    const w = await addWorkout(ctx);
    await addWorkoutExercise(ctx, w.id, used.id);
    const { result } = renderHook(() => useExercises(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <DbProvider ctx={ctx}>{children}</DbProvider>
      ),
    });
    await waitFor(() => {
      expect(result.current.data?.some((e) => e.id === used.id)).toBe(true);
    });
  });
});
