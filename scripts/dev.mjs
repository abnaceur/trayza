import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { existsSync } from "node:fs";
process.loadEnvFile("apps/backend/packages/api/.env");
const env = {
  ...process.env,
  MERCUR_BACKEND_URL: "http://127.0.0.1:29100",
  VITE_MERCUR_BACKEND_URL: "http://127.0.0.1:29100",
  MERCUR_DISABLE_TELEMETRY: "true",
  MEDUSA_DISABLE_TELEMETRY: "true",
};
const tasks = [
  { cwd: ".", args: ["scripts/backend.mjs", "dev"] },
  {
    cwd: "apps/backend/apps/admin",
    args: [
      "../../node_modules/vite/bin/vite.js",
      "--port",
      "7100",
      "--host",
      "127.0.0.1",
      "--strictPort",
    ],
  },
  {
    cwd: "apps/backend/apps/vendor",
    args: [
      "../../node_modules/vite/bin/vite.js",
      "--port",
      "7101",
      "--host",
      "127.0.0.1",
      "--strictPort",
    ],
  },
];
if (existsSync("node_modules/next/dist/bin/next"))
  tasks.push({
    cwd: "apps/customer-web",
    args: [
      resolve("node_modules/next/dist/bin/next"),
      "dev",
      "--port",
      "3100",
      "--hostname",
      "127.0.0.1",
    ],
  });
const children = tasks.map((task) =>
  spawn(process.execPath, task.args, {
    cwd: resolve(task.cwd),
    env,
    stdio: "inherit",
    detached: process.platform !== "win32",
  }),
);
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  const signalAll = (signal) => {
    for (const child of children) {
      try {
        if (process.platform === "win32") child.kill(signal);
        else process.kill(-child.pid, signal);
      } catch (error) {
        if (error.code !== "ESRCH") throw error;
      }
    }
  };
  signalAll("SIGTERM");
  const forceStopTimer = setTimeout(() => signalAll("SIGKILL"), 12000);
  forceStopTimer.unref();
}
for (const child of children) {
  child.on("error", (error) => {
    console.error(error.message);
    stop(1);
  });
  child.on("exit", (code) => {
    if (!stopping) stop(code ?? 1);
  });
}
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
