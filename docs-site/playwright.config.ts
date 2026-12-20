import { defineConfig } from "@playwright/test";

/**
 * Browser tests for the marketing site. They run against a server that is already up:
 * SITE_BASE_URL (default the dev server on :4710). Chrome as installed, so no browser download.
 */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  reporter: "list",
  use: {
    baseURL: process.env.SITE_BASE_URL || "http://127.0.0.1:4710",
    channel: process.env.PW_CHANNEL || "chrome",
    viewport: { width: 1366, height: 900 },
  },
});
