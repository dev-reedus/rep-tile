import { useTranslation } from "react-i18next";
import { useNow } from "../workout/useNow.ts";
import { useRest } from "./RestProvider.tsx";
import { formatRest, remainingMs } from "./restTimer.ts";

/** The running rest, shown in the workout surface above Finish. */
export function RestBar() {
  const { t } = useTranslation();
  const rest = useRest();
  const now = useNow(250);
  if (rest.state === null) return null;
  // `now` may predate a rest that just started: never count from before it.
  const at = Math.max(now, new Date(rest.state.startedAt).getTime());
  const left = Math.ceil(remainingMs(rest.state, new Date(at)) / 1000);
  return (
    <div
      role="timer"
      aria-label={t("rest.title")}
      className="border-t border-border p-3"
    >
      <span className="text-2xl font-semibold tabular-nums">
        {formatRest(left)}
      </span>
    </div>
  );
}
