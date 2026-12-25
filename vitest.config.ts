import { stillPacks } from "./apps/client/build/stillPacks.ts";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [stillPacks("packages/exercise-data/media")],
  test: {
    include: [
      "packages/*/src/**/*.test.{ts,tsx}",
      "packages/*/scripts/**/*.test.ts",
      "apps/*/src/**/*.test.{ts,tsx}",
    ],
    setupFiles: ["apps/client/src/test/setup.ts"],
    // CI runners are several times slower than a laptop; keep the local
    // limit tight so slow tests show up here first.
    testTimeout: process.env.CI ? 15_000 : 5_000,
  },
});
