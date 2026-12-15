import { Outlet } from "@tanstack/react-router";
import { useWorkoutLayer } from "../features/workout/WorkoutLayer.tsx";
import { WorkoutNavProvider } from "../features/workout/WorkoutNav.tsx";
import { AppShell } from "./AppShell.tsx";

function Layout() {
  const { surface, bar } = useWorkoutLayer();
  return (
    <AppShell surface={surface} bar={bar}>
      <Outlet />
    </AppShell>
  );
}

export function RootLayout() {
  return (
    <WorkoutNavProvider>
      <Layout />
    </WorkoutNavProvider>
  );
}
