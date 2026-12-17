import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "packages/*/src/**/*.test.{ts,tsx}",
      "packages/*/scripts/**/*.test.ts",
      "apps/*/src/**/*.test.{ts,tsx}",
    ],
    setupFiles: ["apps/client/src/test/setup.ts"],
  },
});
