import { defineConfig, devices } from "@playwright/test";

const PORT = 4173;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // On CI, failures also show as annotations on the run, and the HTML report
  // (with traces) is uploaded as an artifact.
  reporter: process.env.CI
    ? [["list"], ["github"], ["html", { open: "never" }]]
    : [["list"]],
  use: {
    baseURL: `http://localhost:${String(PORT)}`,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium-desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 800 },
      },
    },
    { name: "chromium-phone", use: { ...devices["Pixel 7"] } },
    { name: "webkit-phone", use: { ...devices["iPhone 15"] } },
  ],
  webServer: {
    env: { VITE_API_ORIGIN: `http://localhost:${String(PORT)}` },
    command: `pnpm build --outDir .e2e-dist && pnpm preview --outDir .e2e-dist --port ${String(PORT)} --strictPort`,
    port: PORT,
    // Always build fresh: a reused server may be serving a stale dist.
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
