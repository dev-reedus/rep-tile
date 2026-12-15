import { Outlet } from "@tanstack/react-router";
import { useWorkoutLayer } from "../features/workout/WorkoutLayer.tsx";
import { RestProvider } from "../features/rest/RestProvider.tsx";
import { WorkoutNavProvider } from "../features/workout/WorkoutNav.tsx";
import { AppShell } from "./AppShell.tsx";
import { PageUndoProvider, PageUndoToast } from "./PageUndo.tsx";
import { useAppearanceSync } from "./useAppearanceSync.ts";

function Layout() {
  useAppearanceSync();
  const { surface, bar } = useWorkoutLayer();
  return (
    <AppShell surface={surface} bar={bar} overlay={<PageUndoToast />}>
      <Outlet />
    </AppShell>
  );
}

export function RootLayout() {
  return (
    <WorkoutNavProvider>
      <RestProvider>
        <PageUndoProvider>
          <Layout />
        </PageUndoProvider>
      </RestProvider>
    </WorkoutNavProvider>
  );
}
