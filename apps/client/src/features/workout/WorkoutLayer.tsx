import { useEffect } from "react";
import { getSetting } from "../../db/settings.ts";
import { getActiveWorkout } from "../../db/queries.ts";
import { useDb, useDbQuery } from "../../db/react/hooks.ts";
import { usePlatform } from "../../platform/PlatformContext.tsx";
import { useLayoutMode } from "../../shell/useLayoutMode.ts";
import { MinimizedBar } from "./MinimizedBar.tsx";
import { useActiveWorkout } from "./useActiveWorkout.ts";
import { useWorkoutNav } from "./WorkoutNav.tsx";
import { WorkoutSurface } from "./WorkoutSurface.tsx";

/** Decides what the shell shows for the active workout: surface, bar or nothing. */
export function useWorkoutLayer() {
  const ctx = useDb();
  const active = useActiveWorkout();
  const nav = useWorkoutNav();
  const mode = useLayoutMode();
  const { keepAwake } = usePlatform();
  const keepAwakeSetting = useDbQuery(
    (ctx) => getSetting(ctx, "keep_awake"),
    [],
  );

  const workout = active.data ?? null;
  const loaded = !active.loading;

  // A stale `workout=open` (no active workout) is dropped in place. The
  // query result may predate a just-started workout, so ask the DB again.
  const { isOpen, close } = nav;
  useEffect(() => {
    if (!loaded || workout !== null || !isOpen) return;
    let live = true;
    getActiveWorkout(ctx).then(
      (w) => {
        if (live && w === null) close();
      },
      // Can't tell: leave the link; with no workout loaded nothing shows.
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [loaded, workout, isOpen, close, ctx]);

  const wantAwake =
    workout !== null &&
    !keepAwakeSetting.loading &&
    keepAwakeSetting.data !== false;
  useEffect(() => {
    if (!wantAwake) return;
    void keepAwake.keepAwake();
    return () => {
      void keepAwake.allowSleep();
    };
  }, [wantAwake, keepAwake]);

  if (workout === null) return { surface: null, bar: null };
  return nav.isOpen
    ? { surface: <WorkoutSurface workout={workout} mode={mode} />, bar: null }
    : { surface: null, bar: <MinimizedBar workout={workout} /> };
}
