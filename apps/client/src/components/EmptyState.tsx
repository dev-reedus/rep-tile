import type { ReactNode } from "react";
import { Gecko } from "./Gecko.tsx";

/** The gecko, a short message and at most one clear next action. */
export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <section className="flex flex-col items-center gap-4 px-6 py-16 text-center">
      <Gecko decorative />
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="max-w-sm text-muted">{body}</p>
      {action}
    </section>
  );
}
