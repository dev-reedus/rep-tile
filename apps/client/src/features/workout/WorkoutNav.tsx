import { useRouter, useRouterState } from "@tanstack/react-router";
import {
  createContext,
  useCallback,
  useContext,
  useRef,
  type ReactNode,
} from "react";

type WorkoutNav = {
  isOpen: boolean;
  open: () => void;
  /** Back if we pushed the open entry ourselves, else drop the param in place. */
  minimize: () => void;
  /** Drop the param in place (stale link). */
  close: () => void;
  /** Leave the surface for good (discard): like minimize, no entry left behind. */
  leave: () => void;
  /** Replace the open workout with its summary page (after Finish). */
  finishTo: (workoutId: string) => void;
};

const Ctx = createContext<{ current: string | null } | null>(null);

/** Remembers which history entry the "open" push created. */
export function WorkoutNavProvider({ children }: { children: ReactNode }) {
  const pushedKeyRef = useRef<string | null>(null);
  return <Ctx.Provider value={pushedKeyRef}>{children}</Ctx.Provider>;
}

export function useWorkoutNav(): WorkoutNav {
  const router = useRouter();
  const pushedKeyRef = useContext(Ctx);
  if (pushedKeyRef === null)
    throw new Error("useWorkoutNav needs WorkoutNavProvider");
  const isOpen = useRouterState({
    select: (s) => s.location.search.workout === "open",
  });

  const open = useCallback(() => {
    void router
      .navigate({
        to: ".",
        search: (s) => ({ ...s, workout: "open" as const }),
      })
      .then(() => {
        pushedKeyRef.current = router.state.location.state.__TSR_key ?? null;
      });
  }, [router, pushedKeyRef]);

  const close = useCallback(() => {
    pushedKeyRef.current = null;
    void router.navigate({
      to: ".",
      search: (s) => ({ ...s, workout: undefined }),
      replace: true,
    });
  }, [router, pushedKeyRef]);

  const minimize = useCallback(() => {
    const key = router.state.location.state.__TSR_key ?? null;
    if (
      key !== null &&
      key === pushedKeyRef.current &&
      router.history.canGoBack()
    ) {
      pushedKeyRef.current = null;
      router.history.back();
    } else {
      close();
    }
  }, [router, pushedKeyRef, close]);

  const finishTo = useCallback(
    (workoutId: string) => {
      pushedKeyRef.current = null;
      void router.navigate({
        to: "/history/$workoutId",
        params: { workoutId },
        search: (s) => ({ ...s, workout: undefined }),
        replace: true,
      });
    },
    [router, pushedKeyRef],
  );

  return { isOpen, open, minimize, close, leave: minimize, finishTo };
}
