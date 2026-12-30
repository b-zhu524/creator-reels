import { defineConfig } from "@playwright/test";

export default defineConfig({
  outputDir: "artifacts/test-results",
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  // Builds the app once. Each test starts its own server (tests/acceptance/support/app.ts).
  globalSetup: "./tests/acceptance/support/build.ts",
  use: {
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
});
