import { formatElapsed } from "./elapsed.ts";
import { useNow } from "./useNow.ts";

export function WorkoutTimer({
  startedAt,
  className,
}: {
  startedAt: string;
  className?: string;
}) {
  const now = useNow();
  return (
    <span role="timer" className={`tabular-nums ${className ?? ""}`}>
      {formatElapsed(now - Date.parse(startedAt))}
    </span>
  );
}
