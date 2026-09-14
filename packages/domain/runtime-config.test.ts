import { test } from "node:test";
import assert from "node:assert/strict";
import { validateRuntime } from "../../apps/backend/packages/api/src/lib/runtime-config.ts";
const valid = () => ({
  NODE_ENV: "production",
  DATABASE_URL: "postgres://db/hall",
  REDIS_URL: "redis://cache:6379",
  JWT_SECRET: "a".repeat(64),
  COOKIE_SECRET: "b".repeat(64),
  HALL_MFA_ENCRYPTION_KEY: "c".repeat(64),
  HALL_PAYMENT_ENCRYPTION_KEY: "d".repeat(64),
  HALL_MONITOR_TOKEN: "e".repeat(64),
  HALL_WEB_ORIGIN: "https://hall.example",
  HALL_PUBLIC_API_ORIGIN: "https://api.hall.example",
  HALL_ASSET_DIR: "/data/hall",
  MEDUSA_WORKER_MODE: "server",
  ...Object.fromEntries(
    ["STORE_CORS", "ADMIN_CORS", "VENDOR_CORS", "AUTH_CORS"].map((k) => [
      k,
      "https://hall.example",
    ]),
  ),
});
test("production fails closed on demo, missing keys, unsafe origin, asset and worker settings", () => {
  assert.doesNotThrow(() => validateRuntime(valid()));
  for (const change of [
    { HALL_ENABLE_MOCK: "true" },
    { HALL_DEMO_PASSWORD: "x" },
    { HALL_PAYMENT_ENCRYPTION_KEY: "" },
    { COOKIE_SECRET: "a".repeat(64) },
    { HALL_WEB_ORIGIN: "http://hall.example" },
    { HALL_PUBLIC_API_ORIGIN: "https://api.hall.example/path" },
    { HALL_ASSET_DIR: "uploads" },
    { MEDUSA_WORKER_MODE: "" },
    { AUTH_CORS: "*" },
  ])
    assert.throws(() => validateRuntime({ ...valid(), ...change }));
});
