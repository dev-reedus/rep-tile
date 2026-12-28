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
/** The month shown, or the day picked in it (which implies the month). */
export const HistorySearchSchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional()
    .catch(undefined),
  day: z.iso.date().optional().catch(undefined),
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
  // One muscle in links from before several could be picked.
  muscle: z
    .union([
      MuscleSchema.transform((m) => [m]),
      z.array(MuscleSchema).nonempty(),
    ])
    .optional()
    .catch(undefined),
  view: z
    .enum(["mine", "recent", "frequent", "favorites", "legacy"])
    .optional()
    .catch(undefined),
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
  interface HistoryState {
    /** Set on a summary opened from a History row: its link can go back. */
    fromHistory?: boolean;
  }
}
