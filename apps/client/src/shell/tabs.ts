import {
  DumbbellIcon,
  HistoryIcon,
  ListIcon,
  SettingsIcon,
} from "../components/icons.tsx";

export const tabs = [
  { to: "/workout", key: "nav.workout", Icon: DumbbellIcon },
  { to: "/history", key: "nav.history", Icon: HistoryIcon },
  { to: "/exercises", key: "nav.exercises", Icon: ListIcon },
  { to: "/settings", key: "nav.settings", Icon: SettingsIcon },
] as const;
