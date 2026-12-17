import { Link } from "@tanstack/react-router";
import type { ComponentType } from "react";
import { useTranslation } from "react-i18next";
import {
  DumbbellIcon,
  HistoryIcon,
  ListIcon,
  SettingsIcon,
} from "../components/icons.tsx";

const ITEMS: {
  to: string;
  key: string;
  Icon: ComponentType<{ className?: string }>;
}[] = [
  { to: "/workout", key: "nav.workout", Icon: DumbbellIcon },
  { to: "/history", key: "nav.history", Icon: HistoryIcon },
  { to: "/exercises", key: "nav.exercises", Icon: ListIcon },
  { to: "/settings", key: "nav.settings", Icon: SettingsIcon },
];

/** Bottom tab bar on phones, sidebar from 640 px. */
export function Nav({ placement }: { placement: "bottom" | "side" }) {
  const { t } = useTranslation();
  const bottom = placement === "bottom";
  return (
    <nav
      aria-label={t("nav.label")}
      data-placement={placement}
      className={
        bottom
          ? "border-t border-border bg-surface pb-[env(safe-area-inset-bottom)]"
          : "flex h-dvh w-52 shrink-0 flex-col gap-1 border-r border-border bg-surface p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pl-[max(0.75rem,env(safe-area-inset-left))]"
      }
    >
      {!bottom && (
        <p className="flex items-center gap-3 px-3 py-4 text-xl font-bold tracking-tight">
          <img
            src="/icons/icon-192.png"
            alt=""
            className="size-11 rounded-xl"
          />
          {t("app.name")}
        </p>
      )}
      <ul className={bottom ? "grid grid-cols-4" : "flex flex-col gap-1"}>
        {ITEMS.map(({ to, key, Icon }) => (
          <li key={to}>
            <Link
              to={to}
              className={
                bottom
                  ? "flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs text-muted data-[status=active]:text-accent"
                  : "flex min-h-11 items-center gap-3 rounded-lg px-3 text-muted data-[status=active]:bg-bg data-[status=active]:text-accent"
              }
            >
              <Icon />
              {/* Large text: shorten with "…" inside the tab (the link's name stays whole). */}
              <span
                className={bottom ? "w-full truncate px-0.5 text-center" : ""}
              >
                {t(key)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
