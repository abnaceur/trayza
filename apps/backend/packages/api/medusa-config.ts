import { productionLogger } from "./src/lib/production-logger";
import { validateRuntime } from "./src/lib/runtime-config";
import { loadEnv } from "@medusajs/framework/utils";
import { withMercur } from "@mercurjs/core";
import fs from "fs";
import path from "path";

loadEnv(process.env.NODE_ENV || "development", process.cwd());

validateRuntime(process.env);

// Resolves where a dashboard app lives:
// - in the source tree (development): ../../apps/<name>
// - in the production build artifact: hosts that deploy only `.medusa/server` (for example
//   Medusa Cloud) get the panels bundled into ./dashboards/<name> by
//   scripts/bundle-dashboards.mjs during `build`. The compiled config runs from the
//   artifact root, so __dirname points there.
const dashboardAppDir = (name: string) => {
  const bundled = path.join(__dirname, "dashboards", name);
  return fs.existsSync(bundled)
    ? bundled
    : path.join(__dirname, `../../apps/${name}`);
};

module.exports = withMercur({
  ...(process.env.NODE_ENV === "production"
    ? { logger: productionLogger() }
    : {}),
  projectConfig: {
    databaseUrl: process.env.DATABASE_URL,
    ...(process.env.NODE_ENV === "production"
      ? {
          databaseDriverOptions: {
            connection: {
              ssl:
                new URL(process.env.DATABASE_URL!).searchParams.get(
                  "sslmode",
                ) === "disable"
                  ? false
                  : {
                      rejectUnauthorized: true,
                      ...(process.env.HALL_DATABASE_CA_FILE
                        ? {
                            ca: fs.readFileSync(
                              process.env.HALL_DATABASE_CA_FILE,
                              "utf8",
                            ),
                          }
                        : {}),
                    },
            },
          },
        }
      : {}),
    workerMode: (process.env.MEDUSA_WORKER_MODE || "shared") as
      "shared" | "server" | "worker",
    redisUrl: process.env.REDIS_URL,
    http: {
      storeCors: process.env.STORE_CORS!,
      adminCors: process.env.ADMIN_CORS!,
      vendorCors: process.env.VENDOR_CORS!,
      authCors: process.env.AUTH_CORS!,
      jwtSecret: process.env.JWT_SECRET!,
      jwtExpiresIn: "30m",
      cookieSecret: process.env.COOKIE_SECRET!,
    },
  },
  featureFlags: {
    seller_registration: false,
    rbac: true,
  },
  modules: [
    ...(process.env.NODE_ENV !== "test"
      ? [
          {
            resolve: "@medusajs/medusa/event-bus-redis",
            options: {
              redisUrl: process.env.REDIS_URL,
              jobOptions: {
                removeOnComplete: { age: 86400, count: 10000 },
                removeOnFail: { age: 604800, count: 10000 },
              },
            },
          },
          {
            resolve: "@medusajs/medusa/workflow-engine-redis",
            options: { redis: { redisUrl: process.env.REDIS_URL } },
          },
          {
            resolve: "@medusajs/medusa/locking",
            options: {
              providers: [
                {
                  resolve: "@medusajs/medusa/locking-redis",
                  id: "locking-redis",
                  is_default: true,
                  options: { redisUrl: process.env.REDIS_URL },
                },
              ],
            },
          },
        ]
      : []),
    { resolve: "./src/modules/hall-access" },
    { resolve: "./src/modules/hall-operations" },
    { resolve: "./src/modules/hall-menu" },
    { resolve: "./src/modules/hall-ordering" },
    { resolve: "./src/modules/hall-payments" },
    { resolve: "./src/modules/hall-ledger" },
    {
      resolve: "@medusajs/medusa/cache-redis",
      options: {
        redisUrl: process.env.REDIS_URL,
        namespace: "hall:auth-cache:",
        redisOptions: { maxRetriesPerRequest: 2 },
      },
    },
    {
      resolve: "@medusajs/medusa/auth",
      options: {
        providers: [
          { resolve: "@medusajs/medusa/auth-emailpass", id: "emailpass" },
        ],
        mfa: {
          encryption_key: process.env.HALL_MFA_ENCRYPTION_KEY,
          challenge_ttl_seconds: 300,
          challenge_max_attempts: 5,
          recovery_code_count: 8,
          disable_policy: "challenge",
          providers: [
            {
              id: "totp",
              options: {
                issuer: "Courtyard Food Hall",
                digits: 6,
                period: 30,
                window: 1,
              },
            },
          ],
        },
      },
    },
    {
      resolve: "@mercurjs/core/modules/admin-ui",
      options: {
        appDir: dashboardAppDir("admin"),
        path: "/dashboard",
        disable: process.env.HALL_DISABLE_DASHBOARDS === "true",
        viteDevServerPort: 7100,
      },
    },
    {
      resolve: "@mercurjs/core/modules/vendor-ui",
      options: {
        appDir: dashboardAppDir("vendor"),
        path: "/seller",
        disable: process.env.HALL_DISABLE_DASHBOARDS === "true",
        viteDevServerPort: 7101,
      },
    },
    {
      resolve: "@medusajs/medusa/file",
      options: {
        providers: [
          {
            resolve: "@medusajs/medusa/file-local",
            id: "local",
            options: {
              // The local provider bakes this into every uploaded file URL.
              // It must be the publicly reachable origin in production, or
              // images resolve to localhost and render broken.
              backend_url:
                process.env.FILE_BACKEND_URL || "http://localhost:29100/static",
            },
          },
        ],
      },
    },
  ],
});
