import { publicPages } from "./build/publicPages.tsx";
import { cpSync, createReadStream, existsSync, statSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import { moveKitInstructions, readMoveKit } from "./build/movekit.ts";
import { publicMedia, stillPacks } from "./build/stillPacks.ts";
import { stripJsonImportAttributes } from "./src/build/jsonImports.ts";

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
 * (one copy for web and native). Dev serves them at /media/exercises/; a
 * build copies them to dist/media/exercises/, which Capacitor bundles into
 * the apps. Not /exercises/: that is a page route.
 */
function exerciseMedia(official?: ReturnType<typeof readMoveKit>): Plugin {
  let outDir = "dist";
  const dir = official?.dir ?? MEDIA;
  const served = official?.files ?? publicMedia;
  return {
    name: "reptile-exercise-media",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use("/media/exercises", (req, res, next) => {
        let name: string;
        try {
          name = decodeURIComponent((req.url ?? "").split("?")[0] ?? "");
        } catch {
          // A malformed % escape: not one of ours.
          next();
          return;
        }
        const file = join(dir, name);
        const type = TYPES[name.slice(name.lastIndexOf("."))];
        if (
          !served.has(name.replace(/^\//, "")) ||
          !file.startsWith(dir + sep) ||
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
      const dest = join(outDir, "media", "exercises");
      if (official) official.copyTo(dest);
      else
        for (const file of publicMedia)
          cpSync(join(MEDIA, file), join(dest, file));
    },
  };
}

/** Dev only: see stripJsonImportAttributes. */
function devJsonImports(): Plugin {
  return {
    name: "reptile-dev-json-imports",
    apply: "serve",
    transform(code) {
      if (!code.includes(".json")) return null;
      const out = stripJsonImportAttributes(code);
      return out === code ? null : { code: out, map: null };
    },
  };
}

export default defineConfig(({ mode }) => {
  // Dev and builds use the public clips unless the private ones are asked for.
  const official =
    process.env.REPTILE_EDITION === "official"
      ? readMoveKit(
          resolve(import.meta.dirname, "../../private/movekit/optimized"),
        )
      : undefined;
  return {
    server: {
      fs: {
        deny: [
          ".env",
          ".env.*",
          "*.{crt,pem}",
          "**/.git/**",
          "**/private/movekit/**",
          "**/dist-official*/**",
          "**/android/app/src/main/assets/public/**",
          "**/ios/App/App/public/**",
        ],
      },
    },
    define: {
      __MOVEKIT_CLIPS__: official
        ? JSON.stringify(official.media)
        : "undefined",
    },
    plugins: [
      publicPages(resolve(import.meta.dirname, "build/publicPages.css")),
      react(),
      tailwindcss(),
      stillPacks(official ? null : MEDIA),
      exerciseMedia(official),
      official && moveKitInstructions(official.dir),
      devJsonImports(),
      VitePWA({
        registerType: "prompt",
        injectRegister: false,
        workbox: {
          navigateFallbackDenylist: [
            /^\/api\/v1\/exercises\//,
            /^\/(?:it\/)?(?:privacy|delete-account)(?:[/?]|$)/,
          ],
          // Exercise media is not precached. Web thumbnails are unpacked in
          // the background (prefetchStills.ts), videos cached as they play.
          globPatterns: ["**/*.{js,css,html,wasm,json,png,svg,webmanifest}"],
          globIgnores: ["media/**"],
          runtimeCaching: [
            {
              urlPattern: ({ url }) =>
                url.pathname.startsWith("/media/exercises/") &&
                url.pathname.endsWith(".webp"),
              handler: "CacheFirst",
              options: {
                cacheName: "exercise-stills",
                cacheableResponse: { statuses: [200] },
              },
            },
            {
              urlPattern: ({ url }) =>
                url.pathname.startsWith("/media/exercises/") &&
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
    build: {
      target: "es2022",
      outDir: official
        ? mode === "native"
          ? "dist-official-native"
          : "dist-official"
        : "dist",
    },
  };
});
