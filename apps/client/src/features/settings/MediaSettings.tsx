import { Capacitor } from "@capacitor/core";
import { CATALOG } from "@reptile/exercise-data";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { mediaUrl } from "../../components/ExerciseMedia.tsx";
import {
  browserMediaDeps,
  downloadVideos,
  videoUsage,
  VIDEOS_CACHE,
} from "../../platform/prefetchStills.ts";

const videos = CATALOG.flatMap((e) =>
  e.media ? [{ url: mediaUrl(e.media.video), bytes: e.media.videoBytes }] : [],
);
const button =
  "min-h-11 rounded-xl px-3 text-left font-medium text-accent disabled:opacity-50";

function BrowserVideos() {
  const { t, i18n } = useTranslation();
  const [usage, setUsage] = useState<Awaited<ReturnType<typeof videoUsage>>>();
  const [done, setDone] = useState<number | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<"retry" | "error" | null>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    let live = true;
    async function load() {
      try {
        const stats = await videoUsage(window.caches, videos);
        if (live) setUsage(stats);
      } catch {
        if (live) setError("error");
      }
    }
    void load();
    return () => {
      live = false;
      controller.current?.abort();
    };
  }, []);
  const mb = (n: number) =>
    new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 }).format(
      Math.ceil(n / 10000) / 100,
    );
  async function run(clear: boolean) {
    const job = new AbortController();
    controller.current = job;
    setError(null);
    setDone(0);
    try {
      if (clear) await window.caches.delete(VIDEOS_CACHE);
      else
        await downloadVideos(
          browserMediaDeps(false),
          videos,
          job.signal,
          setDone,
        );
      const stats = await videoUsage(window.caches, videos);
      setUsage(stats);
      if (!clear && !job.signal.aborted && stats.remaining > 0)
        setError("retry");
    } catch {
      setError("error");
    } finally {
      controller.current = null;
      setDone(null);
    }
  }
  return (
    <>
      {usage && (
        <p className="px-3 text-sm text-muted">
          {t("mediaStorage.usage", {
            saved: usage.count,
            total: videos.length,
            size: mb(usage.bytes),
          })}
        </p>
      )}
      {error && (
        <p role="alert" className="px-3 text-sm text-danger">
          {t(`mediaStorage.${error}`)}
        </p>
      )}
      {done !== null ? (
        <>
          <progress
            className="mx-3 max-w-full accent-accent"
            value={done}
            max={videos.length}
            aria-label={t("mediaStorage.progress", {
              done,
              total: videos.length,
            })}
          />
          <button
            type="button"
            className={button}
            onClick={() => controller.current?.abort()}
          >
            {t("mediaStorage.stop")}
          </button>
        </>
      ) : (
        usage && (
          <>
            {usage.remaining > 0 && (
              <button
                type="button"
                className={button}
                onClick={() => {
                  void run(false);
                }}
              >
                {t("mediaStorage.all", { size: mb(usage.remaining) })}
              </button>
            )}
            {usage.count > 0 && (
              <button
                type="button"
                className={button + " text-danger"}
                onClick={() => {
                  setConfirm(true);
                }}
              >
                {t("mediaStorage.clear")}
              </button>
            )}
          </>
        )
      )}
      {confirm && (
        <ConfirmDialog
          danger
          title={t("mediaStorage.clear")}
          body={t("mediaStorage.confirm")}
          confirmLabel={t("mediaStorage.clear")}
          cancelLabel={t("common.cancel")}
          onCancel={() => {
            setConfirm(false);
          }}
          onConfirm={() => {
            setConfirm(false);
            void run(true);
          }}
        />
      )}
    </>
  );
}
export function MediaSettings() {
  const { t } = useTranslation();
  return (
    <fieldset className="min-w-0 rounded-2xl bg-surface p-2">
      <legend className="px-3 pt-2 text-sm font-semibold text-muted">
        {t("mediaStorage.title")}
      </legend>
      <div className="flex flex-col gap-1">
        {Capacitor.isNativePlatform() ? (
          <p className="p-3 text-sm">{t("mediaStorage.native")}</p>
        ) : (
          <BrowserVideos />
        )}
      </div>
    </fieldset>
  );
}
