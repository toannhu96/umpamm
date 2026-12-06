import { defineConfig } from "@playwright/test";

/** The live page by default; WEB_URL points the test at a local or preview build. */
const WEB_URL = process.env.WEB_URL ?? "https://umpamm.vercel.app";
const VIEWPORT = { width: 1440, height: 900 };
/** One run waits for a real market to close and for its challenge window. */
const RUN_TIMEOUT_MS = 20 * 60 * 1000;

export default defineConfig({
  testDir: "e2e/web",
  testMatch: "*.spec.ts",
  timeout: RUN_TIMEOUT_MS,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  outputDir: "e2e/web/artifacts/results",
  use: {
    baseURL: WEB_URL,
    viewport: VIEWPORT,
    deviceScaleFactor: 2,
    video: { mode: "on", size: VIEWPORT },
    trace: "retain-on-failure",
    browserName: "chromium",
  },
});
