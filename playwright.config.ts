import { defineConfig } from "@playwright/test";

const baseURL = "http://localhost:3000";

export default defineConfig({
  outputDir: "artifacts/test-results",
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  use: {
    baseURL,
    browserName: "chromium",
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "mobile", testDir: "tests/acceptance" },
    // Not a test suite: `pnpm screens` uses it to save PNGs for visual checks.
    { name: "screens", testDir: "tests/screens" },
  ],
  webServer: {
    command: "pnpm dev",
    url: baseURL,
    // A server already on this port may not be in fixture mode, so never reuse it.
    reuseExistingServer: false,
    env: { SOURCES_MODE: "fixture", LLM_MODE: "fixture" },
  },
});
