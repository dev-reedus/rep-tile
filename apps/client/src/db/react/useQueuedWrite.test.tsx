// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import type { DbContext } from "../context.ts";
import { getRow, updateRow } from "../repository.ts";
import {
  addExercise,
  addSet,
  addWorkout,
  addWorkoutExercise,
  testContext,
} from "../test/helpers.ts";
import { DbProvider } from "./DbProvider.tsx";
import { useQueuedWrite } from "./useQueuedWrite.ts";

async function withSet() {
  const ctx = await testContext();
  const ex = await addExercise(ctx);
  const w = await addWorkout(ctx, { ended_at: null });
  const we = await addWorkoutExercise(ctx, w.id, ex.id);
  const set = await addSet(ctx, we.id, { weight_value: 100 });
  return { ctx, set };
}

function wrapper(ctx: DbContext, onWriteError?: (e: unknown) => void) {
  return ({ children }: { children: ReactNode }) => (
    <DbProvider ctx={ctx} {...(onWriteError ? { onWriteError } : {})}>
      {children}
    </DbProvider>
  );
}

describe("useQueuedWrite", () => {
  it("queued writes apply in order and none is dropped", async () => {
    const { ctx, set } = await withSet();
    const ran: number[] = [];
    const { result } = renderHook(() => useQueuedWrite(), {
      wrapper: wrapper(ctx),
    });
    act(() => {
      for (const v of [102.5, 105, 107.5, 110, 112.5]) {
        result.current(async (c) => {
          // Later writes would overtake slower earlier ones if not queued.
          await new Promise((r) => setTimeout(r, 112.5 - v));
          await updateRow(c, "sets", set.id, { weight_value: v });
          ran.push(v);
        });
      }
    });
    await waitFor(() => {
      expect(ran).toHaveLength(5);
    });
    expect(ran).toEqual([102.5, 105, 107.5, 110, 112.5]);
    expect((await getRow(ctx, "sets", set.id))?.weight_value).toBe(112.5);
  });

  it("a failing write is reported and later writes still run", async () => {
    const { ctx, set } = await withSet();
    const errors: unknown[] = [];
    const { result } = renderHook(() => useQueuedWrite(), {
      wrapper: wrapper(ctx, (e) => errors.push(e)),
    });
    act(() => {
      result.current(() => Promise.reject(new Error("boom")));
      result.current((c) => updateRow(c, "sets", set.id, { weight_value: 80 }));
    });
    await waitFor(async () => {
      expect((await getRow(ctx, "sets", set.id))?.weight_value).toBe(80);
    });
    expect(errors).toHaveLength(1);
  });
});
