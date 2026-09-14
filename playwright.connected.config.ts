import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

export default defineConfig({
  ...base,
  testMatch: "**/*.spec.ts",
  testIgnore: "**/design.spec.ts",
  use: { ...base.use, trace: "off", screenshot: "off", video: "off" },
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
      command: "npm run dev --prefix apps/backend/apps/vendor -- --port 7101 --host 127.0.0.1 --strictPort",
      url: "http://127.0.0.1:7101/seller/login",
      reuseExistingServer: !process.env.CI,
      timeout: 120000,
      env: {
        MERCUR_BACKEND_URL: "http://127.0.0.1:29100",
        VITE_MERCUR_BACKEND_URL: "http://127.0.0.1:29100",
      },
    },
    {
      command: "npm run dev:customer",
      url: "http://127.0.0.1:3100/design",
      reuseExistingServer: !process.env.CI,
      timeout: 120000,
    },
  ],
});
