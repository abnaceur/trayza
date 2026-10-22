import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
if (Number(process.versions.node.split(".")[0]) !== 24)
  throw new Error("Use the pinned Node 24 runtime: nvm use");
const cwd = resolve("apps/backend/packages/api");
if (!existsSync(`${cwd}/.env`))
  throw new Error("Run npm run setup:local first");
process.loadEnvFile(`${cwd}/.env`);
const action = process.argv[2];
let args;
const env = {
  ...process.env,
  MERCUR_DISABLE_TELEMETRY: "true",
  MEDUSA_DISABLE_TELEMETRY: "true",
};
if (action === "test") {
  const db = new URL(env.DATABASE_URL);
  if (
    !["localhost", "127.0.0.1"].includes(db.hostname) ||
    db.port !== "25432" ||
    env.NODE_ENV === "production"
  )
    throw new Error(
      "Integration runner only accepts the isolated local test database",
    );
  Object.assign(env, {
    DB_HOST: "localhost",
    DB_PORT: db.port,
    DB_USERNAME: decodeURIComponent(db.username),
    DB_PASSWORD: decodeURIComponent(db.password),
    PORT: "",
    TEST_TYPE: "integration:http",
    NODE_ENV: "test",
    NODE_OPTIONS: "--experimental-vm-modules",
    HALL_DISABLE_DASHBOARDS: "true",
  });
  args = [
    "../../node_modules/jest/bin/jest.js",
    "--runInBand",
    "--forceExit",
    ...process.argv.slice(3),
  ];
} else if (action === "typecheck") {
  args = ["../../node_modules/typescript/bin/tsc", "--noEmit"];
} else {
  const commands = {
    "eat-and-drink": ["exec", "./src/scripts/bootstrap-eat-and-drink.ts"],
    "video-account": ["exec", "./src/scripts/stakeholder-video-account.ts"],
    "dev-ordering": ["exec", "./src/scripts/enable-development-ordering.ts"],
    "al-wahda-mall": ["exec", "./src/scripts/bootstrap-al-wahda-mall.ts"],
    "reem-mall": ["exec", "./src/scripts/bootstrap-reem-mall.ts"],
    loadseed: ["exec", "./src/scripts/seed-load-catalog.ts"],
    privacy: ["exec", "./src/scripts/privacy-sweep.ts"],
    ledger: ["exec", "./src/scripts/recover-ledger.ts"],
    training: ["exec", "./src/scripts/create-training-order.ts"],
    "local-admin": ["exec", "./src/scripts/bootstrap-local-admin.ts"],
    mail: ["exec", "./src/scripts/flush-local-mail.ts"],
    generate: ["db:generate", process.argv[3] || "hallAccess"],
    migrate: ["db:migrate"],
    seed: ["exec", "./src/scripts/seed.ts"],
    operator: ["exec", "./src/scripts/bootstrap-operator.ts"],
    dev: ["develop", "--port", "29100", "--host", "127.0.0.1"],
    build: ["build"],
  };
  if (!commands[action]) throw new Error("Unknown backend action");
  args = ["../../node_modules/@medusajs/cli/cli.js", ...commands[action]];
  if (action !== "dev") env.HALL_DISABLE_DASHBOARDS = "true";
}
const child = spawn(process.execPath, args, {
  cwd,
  env,
  stdio: "inherit",
  detached: process.platform !== "win32",
});
child.on("error", (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
child.on("exit", (code) => {
  process.exitCode = code ?? 1;
});
let stopping = false;
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    try {
      if (process.platform === "win32") child.kill(signal);
      else process.kill(-child.pid, signal);
    } catch (error) {
      if (error.code !== "ESRCH") throw error;
    }
    // Escalate only when the server process group does not drain gracefully.
    const forceStopTimer = setTimeout(() => {
      try {
        if (process.platform === "win32") child.kill("SIGKILL");
        else process.kill(-child.pid, "SIGKILL");
      } catch (error) {
        if (error.code !== "ESRCH") throw error;
      }
    }, 10000);
    forceStopTimer.unref();
  });
