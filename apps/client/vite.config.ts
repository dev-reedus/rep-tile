import { cpSync, createReadStream, existsSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

const DARK_BG = "#0e1110";
const MEDIA = resolve(
  import.meta.dirname,
  "../../packages/exercise-data/media",
);
const TYPES: Record<string, string> = {
  ".webp": "image/webp",
  ".mp4": "video/mp4",
  ".md": "text/markdown; charset=utf-8",
};

/**
 * The exercise stills and animations live in packages/exercise-data/media
 * (one copy for web and native). Dev serves them at /exercises/; a build
 * copies them to dist/exercises/, which Capacitor bundles into the apps.
 */
function exerciseMedia(): Plugin {
  let outDir = "dist";
  return {
    name: "reptile-exercise-media",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use("/exercises", (req, res, next) => {
        const name = decodeURIComponent((req.url ?? "").split("?")[0] ?? "");
        const file = join(MEDIA, name);
        const type = TYPES[name.slice(name.lastIndexOf("."))];
        if (
          !file.startsWith(MEDIA) ||
          type === undefined ||
          !existsSync(file)
        ) {
          next();
          return;
        }
        const size = statSync(file).size;
        res.setHeader("Content-Type", type);
        res.setHeader("Accept-Ranges", "bytes");
        // Safari asks for video in byte ranges.
        const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
        if (range === null) {
          res.setHeader("Content-Length", size);
          createReadStream(file).pipe(res);
          return;
        }
        const start = range[1] === "" ? 0 : Number(range[1]);
        const end =
          range[2] === "" ? size - 1 : Math.min(Number(range[2]), size - 1);
        res.statusCode = 206;
        res.setHeader(
          "Content-Range",
          `bytes ${String(start)}-${String(end)}/${String(size)}`,
        );
        res.setHeader("Content-Length", end - start + 1);
        createReadStream(file, { start, end }).pipe(res);
      });
    },
    writeBundle() {
      cpSync(MEDIA, join(outDir, "exercises"), { recursive: true });
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    exerciseMedia(),
    VitePWA({
      registerType: "prompt",
      injectRegister: false,
      workbox: {
        // Exercise media is not precached (15 MB): stills are prefetched in
        // the background (prefetchStills.ts), videos cached as they play.
        globPatterns: ["**/*.{js,css,html,wasm,json,png,svg,webmanifest}"],
        globIgnores: ["exercises/**"],
        runtimeCaching: [
          {
            urlPattern: ({ url }) =>
              url.pathname.startsWith("/exercises/") &&
              url.pathname.endsWith(".webp"),
            handler: "CacheFirst",
            options: {
              cacheName: "exercise-stills",
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url }) =>
              url.pathname.startsWith("/exercises/") &&
              url.pathname.endsWith(".mp4"),
            handler: "CacheFirst",
            options: {
              cacheName: "exercise-videos",
              cacheableResponse: { statuses: [200] },
              // Safari plays video through byte ranges of the cached file.
              rangeRequests: true,
            },
          },
        ],
        maximumFileSizeToCacheInBytes: 5_000_000,
        // First install controls the page at once; updates still wait for the user.
        clientsClaim: true,
      },
      manifest: {
        name: "RepTile",
        short_name: "RepTile",
        description: "Offline-first workout diary",
        theme_color: DARK_BG,
        background_color: DARK_BG,
        display: "standalone",
        start_url: "/",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "/icons/maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
    }),
  ],
  build: { target: "es2022" },
});
