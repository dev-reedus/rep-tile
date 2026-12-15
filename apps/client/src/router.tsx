import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  Navigate,
  retainSearchParams,
  type RouterHistory,
} from "@tanstack/react-router";
import { z } from "zod";
import { ExercisesPage } from "./features/exercises/ExercisesPage.tsx";
import { HistoryPage } from "./features/history/HistoryPage.tsx";
import { SettingsPage } from "./features/settings/SettingsPage.tsx";
import { WorkoutPage } from "./features/workout/WorkoutPage.tsx";
import { AppShell } from "./shell/AppShell.tsx";

/** `workout=open` shows the active workout surface; anything else is dropped. */
export const RootSearchSchema = z.object({
  workout: z.literal("open").optional().catch(undefined),
});
export type RootSearch = z.infer<typeof RootSearchSchema>;

const rootRoute = createRootRoute({
  validateSearch: RootSearchSchema,
  search: { middlewares: [retainSearchParams(["workout"])] },
  component: () => (
    <AppShell>
      <Outlet />
    </AppShell>
  ),
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: () => <Navigate to="/workout" replace />,
});

const workoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/workout",
  component: WorkoutPage,
});
const historyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/history",
  component: HistoryPage,
});
const exercisesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/exercises",
  component: ExercisesPage,
});
const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/settings",
  component: SettingsPage,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  workoutRoute,
  historyRoute,
  exercisesRoute,
  settingsRoute,
]);

export function createAppRouter(opts: { history?: RouterHistory } = {}) {
  return createRouter({
    routeTree,
    ...(opts.history ? { history: opts.history } : {}),
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
