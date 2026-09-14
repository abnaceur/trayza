import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/staff",
  workers: 1,
  timeout: 45000,
  use: {
    actionTimeout: 15000,
    baseURL: "http://127.0.0.1:3100",
    launchOptions: {
      executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
      args: ["--no-sandbox"],
    },
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  reporter: "list",
  webServer: [
    {
      command: "node scripts/backend.mjs dev",
      url: "http://127.0.0.1:29100/health",
      reuseExistingServer: !process.env.CI,
      timeout: 120000,
      gracefulShutdown: { signal: "SIGTERM", timeout: 10000 },
      env: { HALL_DISABLE_DASHBOARDS: "true", HALL_ENABLE_MOCK: "true" },
    },
    {
      command: "npm run dev:customer",
      url: "http://127.0.0.1:3100/staff",
      reuseExistingServer: !process.env.CI,
      timeout: 120000,
      gracefulShutdown: { signal: "SIGTERM", timeout: 10000 },
    },
  ],
});
