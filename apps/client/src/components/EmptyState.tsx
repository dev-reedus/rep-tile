import type { ReactNode } from "react";
import { Gecko, type GeckoPose } from "./Gecko.tsx";

/** The gecko, a short message and at most one clear next action. */
export function EmptyState({
  title,
  body,
  pose = "plates",
  action,
}: {
  title: string;
  body: string;
  pose?: GeckoPose;
  action?: ReactNode;
}) {
  return (
    <section className="flex flex-col items-center gap-4 px-6 py-16 text-center">
      <Gecko pose={pose} decorative />
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="max-w-sm text-muted">{body}</p>
      {action}
    </section>
  );
}

export function EmptyMessage({
  pose,
  children,
}: {
  pose: GeckoPose;
  children: ReactNode;
}) {
  return (
    <p className="flex items-center justify-center gap-3 py-3 text-muted">
      <Gecko
        pose={pose}
        decorative
        className={
          pose === "search" || pose === "progress" ? "size-20" : "size-16"
        }
      />
      {children}
    </p>
  );
}
