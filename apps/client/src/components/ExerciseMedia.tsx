import { hostedMedia, mediaFor, useRelease } from "../sync/media.ts";
import { AnimationViewer } from "./AnimationViewer.tsx";
import {
  canonicalId,
  isWeakDemo,
  CATALOG,
  CATALOG_BY_ID,
} from "@reptile/exercise-data";
import type { Exercise } from "@reptile/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Capacitor } from "@capacitor/core";
import { isLanguage } from "../i18n/language.ts";
import { browserMediaDeps, cacheVideo } from "../platform/prefetchStills.ts";
import { usePrefersReducedMotion } from "../platform/usePrefersReducedMotion.ts";
import { PauseIcon, PlayIcon } from "./icons.tsx";
import { MuscleMap } from "./MuscleMap.tsx";

type MediaExercise = Pick<
  Exercise,
  "id" | "primary_muscles" | "secondary_muscles"
>;

/**
 * URL of a bundled media file (copied to /media/exercises/ at build time).
 * Not /exercises/: a real folder there would shadow the Exercises route on
 * static hosts that redirect directories.
 */
export function mediaUrl(file: string): string {
  return `/media/exercises/${file}`;
}

// The drawings are dark on white: a white card in both themes, no filters.
const CARD = "overflow-hidden rounded-xl bg-white";

// The wide clips of the official edition need a wide large thumbnail.
const WIDE_STILLS =
  hostedMedia || CATALOG.some((e) => e.media?.provider === "movekit");
const LARGE_THUMB = WIDE_STILLS
  ? "aspect-video w-28 @3xl/page:w-32 @5xl/page:w-44"
  : "size-20 @3xl/page:size-24 @5xl/page:size-28";

/**
 * A list thumbnail, 40×40 or `large`: the exercise's still, or the muscle map
 * for custom exercises and when the still cannot load. Decorative: the row
 * names it.
 */
export function ExerciseThumb({
  exercise,
  large = false,
}: {
  exercise: MediaExercise;
  large?: boolean;
}) {
  const media = mediaFor(exercise.id, useRelease());
  const [failed, setFailed] = useState<string>();
  return (
    <span
      className={`flex shrink-0 items-center justify-center ${large ? LARGE_THUMB : "h-10 w-10"} ${CARD}`}
    >
      {media !== undefined &&
      (hostedMedia || !isWeakDemo(exercise.id)) &&
      failed !== media.still ? (
        <img
          src={mediaUrl(media.still)}
          alt=""
          width={40}
          height={40}
          loading="lazy"
          decoding="async"
          onError={() => {
            setFailed(media.still);
          }}
          className="h-full w-full object-contain"
        />
      ) : (
        <MuscleMap
          primary={exercise.primary_muscles}
          secondary={exercise.secondary_muscles}
          decorative
          unlabelled
          className={large ? "aspect-[210/200] h-[90%]" : "w-9"}
        />
      )}
    </span>
  );
}

/**
 * The looping demonstration of a library exercise; nothing for custom ones.
 * Muted and inline; waits for Play under reduced motion; pauses off screen
 * and while the app is hidden; falls back to the still if the video fails.
 */
export function ExerciseAnimation(props: AnimationProps) {
  const release = useRelease();
  return <Demo key={props.exercise.id + (release?.version ?? "")} {...props} />;
}
function Demo(props: AnimationProps) {
  const { t, i18n } = useTranslation();
  const [show, setShow] = useState(false);
  if (!hostedMedia && !show && isWeakDemo(props.exercise.id)) {
    const source = CATALOG_BY_ID.get(canonicalId(props.exercise.id))?.media
      ?.variantOf;
    if (!source) return null;
    return (
      <button
        type="button"
        className="min-h-11 rounded-xl border border-border px-3 text-sm text-muted"
        onClick={() => {
          setShow(true);
        }}
      >
        {t("media.showRelated", {
          name: source[isLanguage(i18n.language) ? i18n.language : "en"],
        })}
      </button>
    );
  }
  return <Player {...props} />;
}
type AnimationProps = {
  exercise: MediaExercise;
  name: string;
  large?: boolean;
};
function Player({ exercise, name, large = false }: AnimationProps) {
  const { t, i18n } = useTranslation();
  const media = mediaFor(exercise.id, useRelease());
  const reduced = usePrefersReducedMotion();
  const [wanted, setWanted] = useState(!reduced);
  // Reduced motion switched on mid-view: stop, and wait for Play again.
  const [wasReduced, setWasReduced] = useState(reduced);
  if (reduced !== wasReduced) {
    setWasReduced(reduced);
    if (reduced) setWanted(false);
  }
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState<HTMLVideoElement | null>(null);
  const onScreen = useRef(true);

  const apply = useCallback(
    (want: boolean) => {
      const v = ref.current;
      if (v === null) return;
      if (
        !expanded &&
        want &&
        onScreen.current &&
        document.visibilityState !== "hidden"
      )
        // Autoplay can be refused (power saving); the toggle still works.
        v.play().catch(() => undefined);
      else v.pause();
    },
    [expanded],
  );

  useEffect(() => {
    if (reduced) apply(false);
  }, [reduced, apply]);

  useEffect(() => {
    const v = ref.current;
    if (v === null) return;
    if (expanded) v.pause();
    const io =
      typeof IntersectionObserver === "function"
        ? new IntersectionObserver((entries) => {
            onScreen.current = entries.some((e) => e.isIntersecting);
            apply(wanted);
          })
        : undefined;
    io?.observe(v);
    const onVisibility = () => {
      apply(wanted);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      io?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [apply, wanted, expanded]);

  if (media === undefined) return null;
  const cache = () => {
    void cacheVideo(
      mediaUrl(media.video),
      browserMediaDeps(Capacitor.isNativePlatform()),
    );
  };
  const wide = media.provider === "movekit";
  const size = wide ? "max-w-lg" : large ? "max-w-60 md:max-w-80" : "max-w-60";
  const frame = wide
    ? "aspect-video h-auto w-full object-contain"
    : "aspect-square w-full";
  // A stand-in clip is named for what it shows, never as this exercise.
  const variation =
    media.variantOf?.[isLanguage(i18n.language) ? i18n.language : "en"];
  const label = t("media.demo", { name: variation ?? name });
  const note = variation !== undefined && (
    <p className="mt-1 text-center text-xs text-muted">
      {t(isWeakDemo(exercise.id) ? "media.related" : "media.variation", {
        name: variation,
      })}
    </p>
  );
  if (failed)
    return (
      <div className={`mx-auto w-full ${size}`}>
        <div className={CARD}>
          <img
            src={mediaUrl(media.still)}
            alt={label}
            width={180}
            height={180}
            className={frame}
          />
        </div>
        {note}
      </div>
    );
  return (
    <div className={`mx-auto w-full ${size}`}>
      <div className={`relative ${CARD}`}>
        <video
          ref={ref}
          src={mediaUrl(media.video)}
          poster={mediaUrl(media.still)}
          aria-label={label}
          width={180}
          height={180}
          muted
          loop
          playsInline
          autoPlay={!reduced}
          preload={reduced ? "none" : "auto"}
          onError={() => {
            setFailed(true);
          }}
          onPlaying={cache}
          className={frame}
        />
        <button
          type="button"
          ref={opener}
          aria-label={t("media.expand")}
          className="absolute inset-0 flex items-end justify-start p-1"
          onClick={() => {
            const v = ref.current;
            if (v) {
              v.pause();
              setExpanded(v);
            }
          }}
        >
          <span className="grid size-11 place-items-center rounded-full bg-black/50 text-white">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="size-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6" />
            </svg>
          </span>
        </button>
        {expanded && (
          <AnimationViewer
            title={label}
            source={expanded}
            playing={wanted}
            onPlayChange={setWanted}
            onPlaying={cache}
            onClose={(time) => {
              if (time !== undefined && ref.current)
                ref.current.currentTime = time;
              setExpanded(null);
              opener.current?.focus({ preventScroll: true });
            }}
          />
        )}
        <button
          type="button"
          aria-label={wanted ? t("media.pause") : t("media.play")}
          onClick={() => {
            const next = !wanted;
            setWanted(next);
            apply(next);
          }}
          className="absolute right-1 bottom-1 flex min-h-11 min-w-11 items-center justify-center rounded-full bg-black/50 text-white"
        >
          {wanted ? (
            <PauseIcon className="h-5 w-5" />
          ) : (
            <PlayIcon className="h-5 w-5" />
          )}
        </button>
      </div>
      {note}
    </div>
  );
}
