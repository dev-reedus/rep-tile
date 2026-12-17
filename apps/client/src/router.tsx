import {
  createRootRoute,
  createRoute,
  createRouter,
  Navigate,
  retainSearchParams,
  type RouterHistory,
} from "@tanstack/react-router";
import { EquipmentSchema, MuscleSchema } from "@reptile/shared";
import { z } from "zod";
import { ExercisesPage } from "./features/exercises/ExercisesPage.tsx";
import { ExerciseProgressPage } from "./features/progress/ExerciseProgressPage.tsx";
import { HistoryPage } from "./features/history/HistoryPage.tsx";
import { WorkoutSummaryPage } from "./features/history/WorkoutSummaryPage.tsx";
import { SettingsPage } from "./features/settings/SettingsPage.tsx";
import { WorkoutPage } from "./features/workout/WorkoutPage.tsx";
import { CopyWorkoutPage } from "./features/workout/CopyWorkoutPage.tsx";
import { RoutineEditorPage } from "./features/routines/RoutineEditorPage.tsx";
import { LoadError } from "./components/LoadError.tsx";
import { RootLayout } from "./shell/RootLayout.tsx";

/** `workout=open` shows the active workout surface; anything else is dropped. */
export const RootSearchSchema = z.object({
  workout: z.literal("open").optional().catch(undefined),
});
export type RootSearch = z.infer<typeof RootSearchSchema>;

const rootRoute = createRootRoute({
  validateSearch: RootSearchSchema,
  search: { middlewares: [retainSearchParams(["workout"])] },
  component: RootLayout,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: () => <Navigate to="/workout" replace />,
});

// Keep the plan filter when opening a routine, returning, or reloading.
const planSearch = z.object({ plan: z.uuid().optional().catch(undefined) });
const workoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/workout",
  validateSearch: planSearch,
  component: WorkoutPage,
});
const routineEditorRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/workout/routines/$routineId",
  validateSearch: planSearch,
  component: RoutineEditorPage,
});
const copyWorkoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/workout/copy",
  component: CopyWorkoutPage,
});
/** `pages` = how many pages of History are shown (Show more), kept for Back. */
export const HistorySearchSchema = z.object({
  pages: z.number().int().min(1).max(1000).optional().catch(undefined),
});
const historyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/history",
  validateSearch: HistorySearchSchema,
  component: HistoryPage,
});
const workoutSummaryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/history/$workoutId",
  component: WorkoutSummaryPage,
});
export const ExercisesSearchSchema = z.object({
  q: z.string().max(200).optional().catch(undefined),
  muscle: MuscleSchema.optional().catch(undefined),
  view: z.enum(["recent", "frequent", "favorites"]).optional().catch(undefined),
  equipment: EquipmentSchema.optional().catch(undefined),
});
const exercisesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/exercises",
  validateSearch: ExercisesSearchSchema,
  component: ExercisesPage,
});
const exerciseProgressRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/exercises/$exerciseId",
  component: ExerciseProgressPage,
});
const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/settings",
  component: SettingsPage,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  workoutRoute,
  routineEditorRoute,
  copyWorkoutRoute,
  historyRoute,
  workoutSummaryRoute,
  exercisesRoute,
  exerciseProgressRoute,
  settingsRoute,
]);

export function createAppRouter(opts: { history?: RouterHistory } = {}) {
  return createRouter({
    routeTree,
    defaultErrorComponent: LoadError,
    ...(opts.history ? { history: opts.history } : {}),
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
