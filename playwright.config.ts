import { defineConfig, devices } from "@playwright/test";

// With PIPELINE_URL unset, test the local production build.
// Set PIPELINE_URL to validate the deployed copy instead.
const externalUrl = process.env.PIPELINE_URL;
const localUrl = "http://127.0.0.1:4173";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  workers: 1,
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    ...devices["Desktop Chrome"],
    baseURL: externalUrl || localUrl,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: externalUrl
    ? undefined
    : {
        command: "npm run preview -- --host 127.0.0.1 --port 4173 --strictPort",
        url: localUrl,
        timeout: 60_000,
        reuseExistingServer: false,
      },
});
