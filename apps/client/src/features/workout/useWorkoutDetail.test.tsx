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
import { updateRow } from "../../db/repository.ts";
import { deleteWorkout, updateWorkoutTimes } from "../history/actions.ts";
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

  it("marks record sets of this workout", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const old = await addWorkout(ctx);
    const oldWe = await addWorkoutExercise(ctx, old.id, ex.id);
    await addSet(ctx, oldWe.id, { weight_value: 100, reps: 5 });
    const w = await addWorkout(ctx, {
      started_at: "2026-02-01T10:00:00.000Z",
      ended_at: null,
    });
    const we = await addWorkoutExercise(ctx, w.id, ex.id);
    const record = await addSet(ctx, we.id, { weight_value: 102.5, reps: 5 });
    await addSet(ctx, we.id, { position: 1, weight_value: 90, reps: 5 });
    const loaded = await loadLoggedWorkout(ctx, w.id);
    expect(loaded?.exercises[0]?.prSetIds).toEqual(new Set([record.id]));
  });

  it("loads earlier history for stars once per exercise, not on every refresh", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const old = await addWorkout(ctx);
    const oldWe = await addWorkoutExercise(ctx, old.id, ex.id);
    await addSet(ctx, oldWe.id, { weight_value: 100, reps: 5 });
    const w = await addWorkout(ctx, {
      started_at: "2026-02-01T10:00:00.000Z",
      ended_at: null,
    });
    const we = await addWorkoutExercise(ctx, w.id, ex.id);
    let historyQueries = 0;
    const counting: DbContext = {
      ...ctx,
      db: {
        ...ctx.db,
        all: (sql, params) => {
          if (sql.includes("session_started_at")) historyQueries++;
          return ctx.db.all(sql, params);
        },
      },
    };
    const cache = createLoadCache();
    await loadLoggedWorkout(counting, w.id, cache);
    // A record set logged after the first load still gets its star.
    const record = await addSet(ctx, we.id, { weight_value: 105, reps: 5 });
    const later = await loadLoggedWorkout(counting, w.id, cache);
    expect(historyQueries).toBe(1);
    expect(later?.exercises[0]?.prSetIds).toEqual(new Set([record.id]));
  });

  it("moving the workout's start reloads last time's sets", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const old = await addWorkout(ctx); // 2026-01-10
    const oldWe = await addWorkoutExercise(ctx, old.id, ex.id);
    await addSet(ctx, oldWe.id, { weight_value: 90, reps: 3 });
    const w = await addWorkout(ctx, {
      started_at: "2026-02-01T10:00:00.000Z",
      ended_at: "2026-02-01T11:00:00.000Z",
    });
    await addWorkoutExercise(ctx, w.id, ex.id);
    const cache = createLoadCache();
    const first = await loadLoggedWorkout(ctx, w.id, cache);
    expect(first?.exercises[0]?.previous).toHaveLength(1);
    await updateRow(ctx, "workouts", w.id, {
      started_at: "2026-01-05T10:00:00.000Z",
      ended_at: "2026-01-05T11:00:00.000Z",
    });
    const moved = await loadLoggedWorkout(ctx, w.id, cache);
    expect(moved?.exercises[0]?.previous).toEqual([]);
  });

  it("deleting or moving a past workout refreshes the live stars and last time", async () => {
    const ctx = await testContext();
    const ex = await addExercise(ctx);
    const a = await addWorkout(ctx, {
      started_at: "2026-01-05T10:00:00.000Z",
      ended_at: "2026-01-05T11:00:00.000Z",
    });
    const aWe = await addWorkoutExercise(ctx, a.id, ex.id);
    await addSet(ctx, aWe.id, { weight_value: 100, reps: 5 });
    const b = await addWorkout(ctx, {
      started_at: "2026-01-10T10:00:00.000Z",
      ended_at: "2026-01-10T11:00:00.000Z",
    });
    const bWe = await addWorkoutExercise(ctx, b.id, ex.id);
    await addSet(ctx, bWe.id, { weight_value: 110, reps: 5 });
    const live = await addWorkout(ctx, {
      started_at: "2026-02-01T10:00:00.000Z",
      ended_at: null,
    });
    const we = await addWorkoutExercise(ctx, live.id, ex.id);
    const set = await addSet(ctx, we.id, { weight_value: 105, reps: 5 });
    const cache = createLoadCache();
    const before = await loadLoggedWorkout(ctx, live.id, cache);
    expect(before?.exercises[0]?.prSetIds.size).toBe(0);
    expect(before?.exercises[0]?.previous[0]?.weight_value).toBe(110);

    await deleteWorkout(ctx, b.id);
    const afterDelete = await loadLoggedWorkout(ctx, live.id, cache);
    expect(afterDelete?.exercises[0]?.prSetIds).toEqual(new Set([set.id]));
    expect(afterDelete?.exercises[0]?.previous[0]?.weight_value).toBe(100);

    // Moving A after the live workout's start removes it from "before".
    await updateWorkoutTimes(ctx, a.id, {
      startedAt: "2026-02-02T10:00:00.000Z",
      endedAt: "2026-02-02T11:00:00.000Z",
    });
    const afterMove = await loadLoggedWorkout(ctx, live.id, cache);
    expect(afterMove?.exercises[0]?.previous).toEqual([]);
  });
});
