import {
  hostedMedia,
  mediaStore,
  mediaFor,
  useRelease,
} from "../../sync/media.ts";
import { Capacitor } from "@capacitor/core";
import { CATALOG, OFFICIAL } from "@reptile/exercise-data";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { diaryBytes } from "../../db/queries.ts";
import { useDbQuery } from "../../db/react/hooks.ts";
import { availableBytes } from "../../platform/storage.ts";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { mediaUrl } from "../../components/ExerciseMedia.tsx";
import {
  browserMediaDeps,
  downloadVideos,
  mediaUsage,
  STILLS_CACHE,
  VIDEOS_CACHE,
} from "../../platform/prefetchStills.ts";

function mediaFiles(kind: "video" | "still") {
  const files = new Map<string, number>();
  for (const { id } of CATALOG) {
    const media = mediaFor(id, mediaStore.snapshot());
    if (media)
      files.set(
        mediaUrl(media[kind]),
        kind === "video" ? media.videoBytes : (media.stillBytes ?? 0),
      );
  }
  return Array.from(files, ([url, bytes]) => ({ url, bytes }));
}

const button =
  "min-h-11 rounded-xl px-3 text-left font-medium text-accent disabled:opacity-50";

function BrowserVideos({ refresh }: { refresh: () => void }) {
  const [videos] = useState(() => mediaFiles("video"));
  const { t, i18n } = useTranslation();
  const [usage, setUsage] = useState<Awaited<ReturnType<typeof mediaUsage>>>();
  const [done, setDone] = useState<number | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<"retry" | "error" | null>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    let live = true;
    async function load() {
      try {
        const stats = await mediaUsage(window.caches, videos, VIDEOS_CACHE);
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
  }, [videos]);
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
      const stats = await mediaUsage(window.caches, videos, VIDEOS_CACHE);
      setUsage(stats);
      if (!clear && !job.signal.aborted && stats.remaining > 0)
        setError("retry");
    } catch {
      setError("error");
    } finally {
      refresh();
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
async function thumbnailBytes(native: boolean) {
  try {
    if (OFFICIAL || hostedMedia) {
      const files = mediaFiles("still");
      if (native) return files.reduce((total, file) => total + file.bytes, 0);
      return (await mediaUsage(window.caches, files, STILLS_CACHE)).bytes;
    }
    const packs = await import("virtual:exercise-still-packs");
    if (native) return packs.totalBytes;
    const files = packs.default.flatMap((pack) =>
      pack.entries.map(([url, , bytes]) => ({ url, bytes })),
    );
    return (await mediaUsage(window.caches, files, STILLS_CACHE)).bytes;
  } catch {
    return null;
  }
}

function StorageSummary({
  native,
  revision,
}: {
  native: boolean;
  revision: number;
}) {
  const { t, i18n } = useTranslation();
  const { data: diary } = useDbQuery(diaryBytes, []);
  const [free, setFree] = useState<number | null>(null);
  const [stills, setStills] = useState<number | null>();
  useEffect(() => {
    let live = true;
    function load() {
      void availableBytes(native).then((bytes) => {
        if (live) setFree(bytes);
      });
      void thumbnailBytes(native).then((bytes) => {
        if (live) setStills(bytes);
      });
    }
    load();
    window.addEventListener("focus", load);
    window.addEventListener("reptile:thumbnails", load);
    return () => {
      live = false;
      window.removeEventListener("focus", load);
      window.removeEventListener("reptile:thumbnails", load);
    };
  }, [native, revision]);
  const size = (n: number | null | undefined) =>
    n == null
      ? t("mediaStorage.unknown")
      : new Intl.NumberFormat(i18n.language, {
          style: "unit",
          unit: n >= 1e9 ? "gigabyte" : "megabyte",
          maximumFractionDigits: 2,
        }).format(n / (n >= 1e9 ? 1e9 : 1e6));
  const rows = [
    [t("mediaStorage.diary"), size(diary)],
    [t("mediaStorage.thumbnails"), size(stills)],
  ];

  if (free !== null)
    rows.push([
      t(native ? "mediaStorage.device" : "mediaStorage.quota"),
      size(free),
    ]);
  return (
    <>
      <dl className="space-y-2 px-3 py-2 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="flex flex-wrap justify-between gap-x-3">
            <dt>{label}</dt>
            <dd className="font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {free !== null && free < (native ? 500 : 50) * 1e6 && (
        <p role="alert" className="px-3 py-2 text-sm font-medium text-danger">
          {t(native ? "mediaStorage.lowDevice" : "mediaStorage.lowQuota")}
        </p>
      )}
    </>
  );
}

export function MediaSettings() {
  const release = useRelease();
  return <MediaPanel key={release?.version ?? "static"} />;
}
function MediaPanel() {
  const { t, i18n } = useTranslation();
  const [revision, setRevision] = useState(0);
  const native = Capacitor.isNativePlatform();
  return (
    <fieldset className="min-w-0 card p-2">
      <legend className="px-3 pt-2 text-sm font-bold text-accent">
        {t("mediaStorage.title")}
      </legend>
      <div className="flex flex-col gap-1">
        <StorageSummary native={native} revision={revision} />
        <h3 className="px-3 pt-2 font-semibold">
          {t("mediaStorage.animations")}
        </h3>
        {native ? (
          <p className="p-3 text-sm">
            {t("mediaStorage.native", {
              size: new Intl.NumberFormat(i18n.language, {
                maximumFractionDigits: 2,
              }).format(
                mediaFiles("video").reduce((sum, file) => sum + file.bytes, 0) /
                  1e6,
              ),
            })}
          </p>
        ) : hostedMedia && !mediaStore.snapshot() ? (
          <p className="p-3 text-muted">{t("mediaStorage.unavailable")}</p>
        ) : (
          <BrowserVideos
            refresh={() => {
              setRevision((n) => n + 1);
            }}
          />
        )}
      </div>
    </fieldset>
  );
}
