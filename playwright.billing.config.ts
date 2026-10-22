import { defineConfig } from "@playwright/test";
import config from "./playwright.marketing.config";

export default defineConfig({
  ...config,
  testMatch: ["stripe-billing.spec.ts", "subscriptions.spec.ts", "subscribe.spec.ts"],
  reporter: [["list"]],
  webServer: {
    command: "npm run dev:customer",
    url: "http://127.0.0.1:3100",
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
  },
});
