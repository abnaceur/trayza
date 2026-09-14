import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { resolve } from "node:path";
const action = process.argv[2] || "api";
process.loadEnvFile(process.env.HALL_ENV_FILE || "/run/secrets/hall_env");
const cwd = resolve("/app/apps/backend/packages/api/.medusa/server");
if (action === "web") {
  const origin = new URL(process.env.HALL_WEB_ORIGIN || "");
  if (origin.protocol !== "https:" || !process.env.HALL_API_URL)
    throw new Error("Configure HTTPS web origin and private API URL");
  await import("/app/apps/customer-web/server.js");
} else if (action === "worker-health") {
  const require = createRequire(resolve(cwd, "package.json")),
    { Client } = require("pg");
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 3000,
  });
  try {
    await client.connect();
    const { rows } = await client.query(
      "select count(*)::int as count from hall_worker_health where name=any($1) and last_succeeded_at > now()-interval '3 minutes' and failures=0",
      [
        [
          "hall-kitchen-routing",
          "hall-payment-recovery",
          "hall-ledger-recovery",
          "hall-notifications",
        ],
      ],
    );
    if (rows[0].count !== 4) process.exitCode = 1;
  } finally {
    await client.end();
  }
} else {
  let args,
    workdir = cwd;
  if (action === "monitor") {
    args = ["/app/scripts/monitor.mjs", ...process.argv.slice(3)];
    workdir = "/app";
  } else {
    if (action === "worker") process.env.MEDUSA_WORKER_MODE = "worker";
    if (action === "api") process.env.MEDUSA_WORKER_MODE = "server";
    const cli = "/app/apps/backend/node_modules/@medusajs/cli/cli.js";
    args = [
      cli,
      ...(action === "migrate"
        ? ["db:migrate"]
        : action === "exec"
          ? ["exec", ...process.argv.slice(3)]
          : ["start", "--host", "0.0.0.0", "--port", "9000"]),
    ];
    if (!["api", "worker", "migrate", "exec", "monitor"].includes(action))
      throw new Error("Unknown runtime command");
  }
  const child = spawn(process.execPath, args, {
    cwd: workdir,
    env: process.env,
    stdio: "inherit",
  });
  for (const signal of ["SIGTERM", "SIGINT"])
    process.on(signal, () => child.kill(signal));
  child.on("error", () => {
    process.exitCode = 1;
  });
  child.on("exit", (code) => {
    process.exitCode = code ?? 1;
  });
}
