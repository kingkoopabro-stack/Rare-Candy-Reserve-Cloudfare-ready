import { defineConfig } from "@playwright/test";

// Local preview harness (Dec 19, 2026): runs against the exact staging
// branch folder served on http://127.0.0.1:8788 (see serve.mjs), because
// headless Chromium on this VM cannot open https://*.pages.dev through
// the outbound proxy (ERR_TUNNEL_CONNECTION_FAILED). The remote preview
// URL browser check therefore stays REMOTE_UNVERIFIED; everything here
// is verified against the identical files, locally.
export default defineConfig({
  testDir: ".",
  testMatch: "**/*.spec.mjs",
  timeout: 60000,
  reporter: [["list"]],
  outputDir: "./test-results",
  use: { baseURL: "http://127.0.0.1:8788" },
  webServer: {
    command: "node serve.mjs",
    url: "http://127.0.0.1:8788",
    reuseExistingServer: false,
    timeout: 30000,
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { viewport: { width: 390, height: 844 } } },
  ],
});
