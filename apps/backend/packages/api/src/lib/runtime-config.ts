import { isAbsolute } from "node:path";
export function validateRuntime(env: NodeJS.ProcessEnv) {
  for (const name of [
    "DATABASE_URL",
    "REDIS_URL",
    "JWT_SECRET",
    "COOKIE_SECRET",
    "HALL_MFA_ENCRYPTION_KEY",
  ]) {
    if (
      !env[name] ||
      env[name]!.length <
        (name.includes("SECRET") || name.includes("KEY") ? 32 : 1)
    )
      throw new Error(`Missing or invalid ${name}`);
  }
  if (env.NODE_ENV !== "production") return;
  if (env.HALL_DEMO_PASSWORD || env.HALL_ENABLE_MOCK === "true")
    throw new Error(
      "Demo access and mock payments are forbidden in production",
    );
  const database = new URL(env.DATABASE_URL!);
  if (
    (database.searchParams.get("sslmode") === "disable" ||
      database.searchParams.get("ssl_mode") === "disable") &&
    database.hostname !== "postgres"
  )
    throw new Error(
      "Unencrypted database transport is restricted to the private Compose postgres service",
    );
  const names = [
    "JWT_SECRET",
    "COOKIE_SECRET",
    "HALL_MFA_ENCRYPTION_KEY",
    "HALL_PAYMENT_ENCRYPTION_KEY",
    "HALL_MONITOR_TOKEN",
  ];
  const keys = names.map((name) => env[name] || "");
  if (keys.some((k) => k.length < 32) || new Set(keys).size !== keys.length)
    throw new Error(
      "Production requires distinct strong authentication, encryption and monitoring keys",
    );
  if (!/^[a-fA-F0-9]{64}$/.test(env.HALL_PAYMENT_ENCRYPTION_KEY!))
    throw new Error("Invalid payment encryption key");
  for (const name of ["HALL_WEB_ORIGIN", "HALL_PUBLIC_API_ORIGIN"]) {
    const u = new URL(env[name] || "");
    if (
      u.protocol !== "https:" ||
      u.username ||
      u.password ||
      u.pathname !== "/" ||
      u.search ||
      u.hash
    )
      throw new Error(`Invalid production ${name}`);
  }
  if (!env.HALL_ASSET_DIR || !isAbsolute(env.HALL_ASSET_DIR))
    throw new Error(
      "Production requires an absolute persistent asset directory",
    );
  if (!["server", "worker", "shared"].includes(env.MEDUSA_WORKER_MODE || ""))
    throw new Error("Production requires an explicit worker mode");
  for (const name of ["STORE_CORS", "ADMIN_CORS", "VENDOR_CORS", "AUTH_CORS"]) {
    if (
      !env[name] ||
      env[name]!.split(",").some((value) => value !== env.HALL_WEB_ORIGIN)
    )
      throw new Error(
        `Production ${name} must match the customer/staff origin`,
      );
  }
}
