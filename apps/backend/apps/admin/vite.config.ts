import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { createRequire } from "node:module";
import { panelAccessibility, panelAccessibilityOptimizer } from "../panel-accessibility";
import { panelDeployment } from "../panel-deployment";

// createRequire (not a static import): the plugin's ESM build can't dynamic-require
// medusa-config.ts, so it silently falls back to base "/" and 404s panel assets.
const require = createRequire(import.meta.url);
const { mercurDashboardPlugin } = require("@mercurjs/dashboard-sdk/vite");

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  // Baked into the panel at build time. For a backend-served production build
  // (e.g. Medusa Cloud) set it to the deployed backend origin so API calls are
  // same-origin; it defaults to http://localhost:9000 for development.
  const backendUrl = env.VITE_MERCUR_BACKEND_URL || env.MERCUR_BACKEND_URL;

  return {
    optimizeDeps: { esbuildOptions: { plugins: [panelAccessibilityOptimizer()] } },
    resolve: {
      alias: [
        {
          find: /^react-router-dom$/,
          replacement: fileURLToPath(
            new URL("../router-compat.ts", import.meta.url),
          ),
        },
      ],
    },
    plugins: [
      panelDeployment(backendUrl),
      panelAccessibility(),
      react(),
      mercurDashboardPlugin({
        medusaConfigPath: "../panel-build.config.cjs",
        ...(backendUrl ? { backendUrl } : {}),
      }),
    ],
  };
});
