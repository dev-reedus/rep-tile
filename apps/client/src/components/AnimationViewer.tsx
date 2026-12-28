import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useBackHandler } from "../platform/backHandlers.ts";
import { PauseIcon, PlayIcon } from "./icons.tsx";

export function AnimationViewer({
  title,
  source,
  playing,
  onPlayChange,
  onClose,
  onPlaying,
}: {
  title: string;
  source: HTMLVideoElement;
  playing: boolean;
  onPlayChange: (next: boolean) => void;
  onClose: (time?: number) => void;
  onPlaying: () => void;
}) {
  const { t, i18n } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [rate, setRate] = useState(1);
  const [position, setPosition] = useState(source.currentTime);
  const [duration, setDuration] = useState(0);
  const close = () => {
    const v = video.current;
    dialog.current?.close();
    onClose(v && v.readyState > 0 ? v.currentTime : undefined);
  };
  useBackHandler(close);
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => {
      el?.close();
    };
  }, []);
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    function sync() {
      if (!v) return;
      if (playing && !document.hidden)
        void v.play().catch((e: unknown) => {
          if (!(e instanceof DOMException && e.name === "AbortError"))
            onPlayChange(false);
        });
      else v.pause();
    }
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
    };
  }, [playing, onPlayChange]);
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") {
          e.preventDefault();
          close();
        }
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overscroll-contain bg-black text-white backdrop:bg-black"
    >
      <div className="flex h-full flex-col pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]">
        <header className="flex items-center justify-between gap-2 px-3">
          <h2 className="truncate font-semibold">{title}</h2>
          <button
            type="button"
            className="min-h-11 min-w-11 text-2xl"
            aria-label={t("howTo.close")}
            onClick={close}
          >
            ×
          </button>
        </header>
        <video
          src={source.src}
          poster={source.poster}
          aria-label={title}
          ref={video}
          className="min-h-0 w-full flex-1 object-contain"
          muted
          playsInline
          loop
          preload="auto"
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            v.currentTime = source.currentTime;
            v.playbackRate = rate;
            setDuration(v.duration);
          }}
          onTimeUpdate={(e) => {
            setPosition(e.currentTarget.currentTime);
          }}
          onPlaying={onPlaying}
          onError={() => {
            close();
          }}
        />
        <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-center gap-x-3 px-3 pb-2">
          <input
            type="range"
            min={0}
            max={duration}
            step="any"
            disabled={!duration}
            value={position}
            aria-label={t("media.seek")}
            className="h-11 w-full cursor-pointer accent-white landscape:min-w-24 landscape:flex-1"
            onChange={(e) => {
              const time = e.currentTarget.valueAsNumber;
              if (video.current) video.current.currentTime = time;
              setPosition(time);
            }}
          />
          <button
            type="button"
            aria-label={playing ? t("media.pause") : t("media.play")}
            className="grid size-11 place-items-center rounded-full bg-white/20"
            onClick={() => {
              onPlayChange(!playing);
            }}
          >
            {playing ? <PauseIcon /> : <PlayIcon />}
          </button>
          <div
            role="group"
            aria-label={t("media.speed")}
            className="flex gap-1"
          >
            {[0.25, 0.5, 1].map((speed) => (
              <button
                type="button"
                key={speed}
                aria-pressed={rate === speed}
                className="min-h-11 min-w-14 rounded-full px-2 font-semibold aria-pressed:bg-white aria-pressed:text-black"
                onClick={() => {
                  setRate(speed);
                  if (video.current) video.current.playbackRate = speed;
                }}
              >
                {speed.toLocaleString(i18n.language)}×
              </button>
            ))}
          </div>
        </div>
      </div>
    </dialog>
  );
}
