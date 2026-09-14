import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const minimumNode = [24, 21, 0];

function requireSupportedNode() {
  const [major, minor, patch] = process.versions.node.split(".").map(Number);
  const meetsMinimum =
    major === minimumNode[0] &&
    (minor > minimumNode[1] ||
      (minor === minimumNode[1] && patch >= minimumNode[2]));

  if (!meetsMinimum)
    throw new Error(
      `Node ${process.versions.node} is unsupported. Run \`nvm use\` to select Node 24.21.0.`,
    );
}

function run(label, command, args) {
  console.log(`\n==> ${label}`);
  const result = spawnSync(command, args, { stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw new Error(`${label} failed with exit code ${result.status ?? 1}`);
}

requireSupportedNode();

if (spawnSync("docker", ["compose", "version"], { stdio: "ignore" }).status !== 0)
  throw new Error("Docker Compose is required to start the local infrastructure");

if (!existsSync("node_modules/next/dist/bin/next"))
  run("Installing root dependencies", npm, ["ci"]);

if (!existsSync("apps/backend/node_modules/@medusajs/cli/cli.js"))
  run("Installing backend dependencies", npm, ["ci", "--prefix", "apps/backend"]);

run("Preparing local API configuration", npm, ["run", "setup:local"]);
run("Starting PostgreSQL, Redis, and Mailpit", npm, ["run", "dev:infra"]);
run("Applying database migrations", npm, ["run", "db:migrate"]);
run("Seeding fictional local data", npm, ["run", "db:seed"]);

console.log("\n==> Starting API, admin, vendor, and customer applications");
console.log("    Customer/staff: http://127.0.0.1:3100");
console.log("    API health:     http://127.0.0.1:29100/health");
console.log("    Mailpit:        http://127.0.0.1:28025\n");

const server = spawn(process.execPath, ["scripts/dev.mjs"], {
  stdio: "inherit",
  detached: process.platform !== "win32",
});

let stopping = false;
function stop(signal) {
  if (stopping) return;
  stopping = true;
  try {
    if (process.platform === "win32") server.kill(signal);
    else process.kill(-server.pid, signal);
  } catch (error) {
    if (error.code !== "ESRCH") throw error;
  }
}

server.on("error", (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
server.on("exit", (code) => {
  process.exitCode = code ?? 1;
});
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => stop(signal));
