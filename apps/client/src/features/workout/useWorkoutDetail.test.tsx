// @vitest-environment jsdom
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { DbProvider } from "../../db/react/DbProvider.tsx";
import {
  addExercise,
  addSet,
  addWorkout,
  addWorkoutExercise,
  testContext,
} from "../../db/test/helpers.ts";
import { addExercises } from "./actions.ts";
import type { DbContext } from "../../db/context.ts";
import {
  createLoadCache,
  loadLoggedWorkout,
  useWorkoutDetail,
} from "./useWorkoutDetail.ts";

describe("useWorkoutDetail", () => {
  it("loads exercises with their rows and last time's sets", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const old = await addWorkout(ctx);
    const oldWe = await addWorkoutExercise(ctx, old.id, ex.id);
    await addSet(ctx, oldWe.id, { weight_value: 90, reps: 3 });
    const w = await addWorkout(ctx, {
      started_at: "2026-02-01T10:00:00.000Z",
      ended_at: null,
    });
    await addExercises(ctx, w.id, [ex.id]);
    const { result } = renderHook(() => useWorkoutDetail(w.id), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <DbProvider ctx={ctx}>{children}</DbProvider>
      ),
    });
    await waitFor(() => {
      expect(result.current.data).toBeDefined();
    });
    const [item] = result.current.data?.exercises ?? [];
    expect(item?.exercise.id).toBe(ex.id);
    expect(item?.sets).toHaveLength(1);
    expect(item?.previous.map((s) => s.weight_value)).toEqual([90]);
    expect(item?.unit).toBe("kg");
  });

  it("loads last time's sets once per exercise, not on every refresh", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const old = await addWorkout(ctx);
    const oldWe = await addWorkoutExercise(ctx, old.id, ex.id);
    await addSet(ctx, oldWe.id, { weight_value: 90, reps: 3 });
    const w = await addWorkout(ctx, {
      started_at: "2026-02-01T10:00:00.000Z",
      ended_at: null,
    });
    await addExercises(ctx, w.id, [ex.id]);
    let previousQueries = 0;
    const counting: DbContext = {
      ...ctx,
      db: {
        ...ctx.db,
        all: (sql, params) => {
          if (sql.includes("ORDER BY w.started_at DESC")) previousQueries++;
          return ctx.db.all(sql, params);
        },
      },
    };
    const cache = createLoadCache();
    const first = await loadLoggedWorkout(counting, w.id, cache);
    await loadLoggedWorkout(counting, w.id, cache);
    const third = await loadLoggedWorkout(counting, w.id, cache);
    expect(previousQueries).toBe(1);
    expect(third?.exercises[0]?.previous).toEqual(
      first?.exercises[0]?.previous,
    );
  });
});
