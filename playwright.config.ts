import { defineConfig } from "@playwright/test";
import "./tests/e2e/local";
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  timeout: 240000,
  expect: { timeout: 10000 },
  use: {
    channel: process.env.PLAYWRIGHT_CHANNEL,
    baseURL: "http://127.0.0.1:3132",
    trace: "off",
    screenshot: "off",
  },
  webServer: {
    command: "node node_modules/next/dist/bin/next start -p 3132 -H 127.0.0.1",
    url: "http://127.0.0.1:3132/gestion",
    reuseExistingServer: false,
  },
});
