import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { tabs } from "./tabs.ts";

/** Floating icon bar on phones, sidebar from 640 px. */
export function Nav({ placement }: { placement: "bottom" | "side" }) {
  const { t } = useTranslation();
  const bottom = placement === "bottom";
  return (
    <nav
      aria-label={t("nav.label")}
      data-placement={placement}
      className={
        bottom
          ? "phone-nav"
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
        {tabs.map(({ to, key, Icon }) => (
          <li key={to}>
            <Link
              to={to}
              title={bottom ? t(key) : undefined}
              className={
                bottom
                  ? "flex h-12 items-center justify-center rounded-full text-muted"
                  : "flex min-h-12 items-center gap-3 rounded-full px-4 font-medium text-muted data-[status=active]:bg-tonal data-[status=active]:font-bold data-[status=active]:text-on-tonal"
              }
            >
              <span className={bottom ? "nav-indicator" : undefined}>
                <Icon />
              </span>
              <span className={bottom ? "sr-only" : undefined}>{t(key)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
