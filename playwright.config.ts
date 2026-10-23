import { randomBytes } from "node:crypto";

import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);
const baseURL = `http://127.0.0.1:${PORT}`;

/*
 * The administrator sign-in fails closed without a key (D-0052), so the server
 * the suite starts gets one made for this run. It is not a real secret and is
 * never written anywhere; the specs sign in through the real two-step flow.
 */
const ADMIN_2FA_KEY =
  process.env.ADMIN_2FA_KEY ?? randomBytes(32).toString("base64");

export default defineConfig({
  testDir: "./tests/e2e",
  // A retry that passes hides a real race; keep it at 0 locally and 1 in CI.
  retries: process.env.CI ? 1 : 0,
  forbidOnly: Boolean(process.env.CI),
  // The default is half the cores (two on a four-core runner). The suite is
  // CPU-bound browser work against one server, and three workers finish it
  // sooner without making a test flaky: nothing here is timing-tuned to a core.
  workers: process.env.CI ? 3 : undefined,
  reporter: process.env.CI
    ? [["github"], ["html", { open: "never" }]]
    : [["list"]],
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        /*
         * Sandboxes and CI images often ship a Chromium that does not match
         * the build this Playwright version would download. Point
         * PLAYWRIGHT_CHROMIUM_EXECUTABLE at the existing binary to use it;
         * unset, Playwright resolves its own browser as normal.
         */
        ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
          ? {
              launchOptions: {
                executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
              },
            }
          : {}),
      },
    },
  ],
  webServer: {
    // Runs the production build so e2e exercises what actually ships.
    command: `pnpm build && pnpm start --port ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    // `next start` is NODE_ENV=production, which the access gate treats as production
    // (D-0053); the suite opts out on purpose, as the launch decision does.
    // NEXT_PUBLIC_APP_URL is the origin canonical and hreflang addresses are
    // built on (D-0057); the suite points it at the server it starts, so a
    // test can follow an alternate link instead of reading a made-up host.
    env: {
      ADMIN_2FA_KEY,
      SITE_ACCESS_GATE: "off",
      NEXT_PUBLIC_APP_URL: baseURL,
    },
    timeout: 180_000,
  },
});
