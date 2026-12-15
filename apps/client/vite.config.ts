import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

const DARK_BG = "#0e1110";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "prompt",
      injectRegister: false,
      workbox: {
        globPatterns: ["**/*.{js,css,html,wasm,json,png,svg,webmanifest}"],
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
