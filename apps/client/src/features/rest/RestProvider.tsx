import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { useDbQuery } from "../../db/react/hooks.ts";
import { usePlatform } from "../../platform/PlatformContext.tsx";
import { restSetLive } from "./queries.ts";
import {
  getRestFeedback,
  loadRecent,
  loadRest,
  saveRecent,
  saveRest,
} from "./restStore.ts";
import {
  adjustRest,
  pushRecent,
  remainingMs,
  restartRest,
  startRest,
  type RestState,
} from "./restTimer.ts";

/** How long "Rest over" stays on screen. */
export const OVER_MS = 10_000;
/** An end noticed later than this (or while hidden) happened "while away". */
const LATE_MS = 2_000;
const EXACT_ASKED_KEY = "reptile.exactAsked";

export type StartInput = {
  workoutId: string;
  setId: string;
  exerciseName: string;
  durationSec: number;
  /** Add this length to the recent chips. */
  remember: boolean;
};

export type RestApi = {
  state: RestState | null;
  /** "Rest over" is showing. */
  over: boolean;
  recent: readonly number[];
  start(input: StartInput): void;
  adjust(deltaSec: number): void;
  restart(durationSec: number): void;
  skip(): void;
  /** Cancels the rest if `setId` started it (the set was unticked). */
  cancelFor(setId: string): void;
  remember(sec: number): void;
};

const RestContext = createContext<RestApi | null>(null);

export function useRest(): RestApi {
  const api = useContext(RestContext);
  if (api === null) throw new Error("useRest outside RestProvider");
  return api;
}

const sameRest = (a: RestState | null, b: RestState | null) =>
  a !== null &&
  b !== null &&
  a.setId === b.setId &&
  a.startedAt === b.startedAt;

/**
 * Owns the one running rest: device-local state, the end of the countdown
 * (vibration, sound, "Rest over") and the native notification for it.
 */
export function RestProvider({
  children,
  storage = localStorage,
}: {
  children: ReactNode;
  storage?: Storage;
}) {
  const { t } = useTranslation();
  const { notifications, haptics, sound } = usePlatform();
  const feedback = useDbQuery((ctx) => getRestFeedback(ctx), []);

  // `current` is the source of truth for handlers and async work; `rest`
  // mirrors it for rendering.
  const [rest, setRest] = useState<RestState | null>(() => loadRest(storage));
  const current = useRef<RestState | null>(rest);
  const [over, setOver] = useState(false);
  const [recent, setRecent] = useState<number[]>(() => loadRecent(storage));
  const [exactPrompt, setExactPrompt] = useState(false);

  const commit = useCallback(
    (next: RestState | null) => {
      current.current = next;
      saveRest(storage, next);
      setRest(next);
    },
    [storage],
  );

  // Notification calls run one at a time, in order, so a cancel can never
  // land before the schedule it should undo.
  const ops = useRef<Promise<void>>(Promise.resolve());
  const enqueue = useCallback((op: () => Promise<void>) => {
    ops.current = ops.current.then(op, op);
  }, []);
  const cancelNotification = useCallback(() => {
    enqueue(() => notifications.cancel());
  }, [enqueue, notifications]);

  const titleBody = useCallback(
    (s: RestState) =>
      [
        t("rest.notification.title"),
        t("rest.notification.body", { exercise: s.exerciseName }),
      ] as const,
    [t],
  );
  const reschedule = useCallback(() => {
    enqueue(async () => {
      const s = current.current;
      if (s?.notified !== true) return;
      await notifications.schedule(new Date(s.endsAt), ...titleBody(s));
    });
  }, [enqueue, notifications, titleBody]);

  const remember = useCallback(
    (sec: number) => {
      setRecent((r) => {
        const next = pushRecent(r, sec);
        saveRecent(storage, next);
        return next;
      });
    },
    [storage],
  );

  const start = useCallback(
    (input: StartInput) => {
      const { remember: keep, ...rest } = input;
      const next = startRest(rest, new Date());
      commit(next);
      setOver(false);
      if (keep) remember(next.durationSec);
      enqueue(async () => {
        const granted = (await notifications.ensurePermission()) === "granted";
        if (!granted || !sameRest(current.current, next)) return;
        const s = current.current;
        if (s === null) return;
        await notifications.schedule(new Date(s.endsAt), ...titleBody(s));
        if (sameRest(current.current, next)) {
          commit({ ...current.current, notified: true } as RestState);
        }
        if (storage.getItem(EXACT_ASKED_KEY) === null) {
          if (!(await notifications.exactAllowed())) {
            storage.setItem(EXACT_ASKED_KEY, "1");
            setExactPrompt(true);
          }
        }
      });
    },
    [commit, enqueue, notifications, remember, storage, titleBody],
  );

  const adjust = useCallback(
    (deltaSec: number) => {
      const s = current.current;
      if (s === null) return;
      commit(adjustRest(s, deltaSec, new Date()));
      reschedule();
    },
    [commit, reschedule],
  );

  const restart = useCallback(
    (durationSec: number) => {
      const s = current.current;
      if (s === null) return;
      commit(restartRest(s, durationSec, new Date()));
      setOver(false);
      remember(durationSec);
      reschedule();
    },
    [commit, remember, reschedule],
  );

  const skip = useCallback(() => {
    commit(null);
    setOver(false);
    cancelNotification();
  }, [commit, cancelNotification]);

  const cancelFor = useCallback(
    (setId: string) => {
      if (current.current?.setId === setId) skip();
    },
    [skip],
  );

  // The rest's set must still be a live set of an unfinished workout.
  const validity = useDbQuery(
    async (ctx) =>
      rest === null
        ? null
        : {
            setId: rest.setId,
            live: await restSetLive(ctx, rest.setId, rest.workoutId),
          },
    [rest?.setId, rest?.workoutId],
  );
  const invalid =
    rest !== null && validity.data?.setId === rest.setId && !validity.data.live;
  const active = invalid ? null : rest;
  useEffect(() => {
    if (!invalid || current.current?.setId !== rest.setId) return;
    // Dropped without a state update: `active` already hides it.
    current.current = null;
    saveRest(storage, null);
    cancelNotification();
  }, [invalid, rest, storage, cancelNotification]);

  // What the end-of-rest callback reads (refs: it runs outside render).
  const feedbackRef = useRef({ vibration: true, sound: false });
  useLayoutEffect(() => {
    if (feedback.data !== undefined) feedbackRef.current = feedback.data;
  }, [feedback.data]);

  // The end of the countdown.
  useEffect(() => {
    if (active === null) return;
    const id = setTimeout(
      () => {
        const s = current.current;
        if (!sameRest(s, active) || s === null) return;
        const lateBy = Date.now() - new Date(s.endsAt).getTime();
        const away = document.visibilityState === "hidden" || lateBy > LATE_MS;
        commit(null);
        if (away) {
          // The notification already told them; otherwise show it quietly.
          setOver(!s.notified);
          return;
        }
        setOver(true);
        if (feedbackRef.current.vibration) void haptics.alert();
        if (feedbackRef.current.sound) sound.play();
        cancelNotification();
      },
      remainingMs(active, new Date()),
    );
    return () => {
      clearTimeout(id);
    };
  }, [active, commit, haptics, sound, cancelNotification]);

  useEffect(() => {
    if (!over) return;
    const id = setTimeout(() => {
      setOver(false);
    }, OVER_MS);
    return () => {
      clearTimeout(id);
    };
  }, [over]);

  const api = useMemo<RestApi>(
    () => ({
      state: active,
      over,
      recent,
      start,
      adjust,
      restart,
      skip,
      cancelFor,
      remember,
    }),
    [active, over, recent, start, adjust, restart, skip, cancelFor, remember],
  );

  return (
    <RestContext.Provider value={api}>
      {children}
      {exactPrompt && (
        <ConfirmDialog
          title={t("rest.exact.title")}
          body={t("rest.exact.body")}
          confirmLabel={t("rest.exact.open")}
          cancelLabel={t("rest.exact.later")}
          onCancel={() => {
            setExactPrompt(false);
          }}
          onConfirm={() => {
            setExactPrompt(false);
            void notifications.openExactSettings();
          }}
        />
      )}
    </RestContext.Provider>
  );
}
