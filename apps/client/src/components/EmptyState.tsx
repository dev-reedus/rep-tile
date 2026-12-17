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
    <section className="flex flex-col items-center gap-3 px-5 py-8 @3xl/page:py-12 text-center">
      <Gecko pose={pose} decorative className="empty-art size-32" />
      <h2 className="section-title">{title}</h2>
      <p className="mb-2 max-w-sm text-pretty text-muted">{body}</p>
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
