import { createRequire } from "node:module";
import { readFile, writeFile, mkdir, statfs, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
const require = createRequire(
  resolve("apps/backend/packages/api/package.json"),
);
const nodemailer = require("nodemailer");
const stateDir = resolve(process.env.HALL_MONITOR_STATE_DIR || ".hall-monitor");
await mkdir(stateDir, { recursive: true, mode: 0o700 });
const stateFile = resolve(stateDir, "state.json");
let state = { key: "", last_sent: 0 };
try {
  state = JSON.parse(await readFile(stateFile, "utf8"));
} catch {}
const rehearsal = process.argv.includes("--self-test");
if (rehearsal && process.env.NODE_ENV === "production")
  throw new Error("Synthetic alert rehearsal is local only");
async function inspect() {
  if (rehearsal) return ["REHEARSAL_WORKER_OFFLINE"];
  const issues = [];
  try {
    const r = await fetch(new URL("/hall/monitor", process.env.HALL_API_URL), {
      headers: { Authorization: `Bearer ${process.env.HALL_MONITOR_TOKEN}` },
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) throw new Error();
    const m = await r.json();
    for (const name of [
      "hall-kitchen-routing",
      "hall-payment-recovery",
      "hall-ledger-recovery",
      "hall-notifications",
    ]) {
      const worker = m.workers.find((w) => w.name === name);
      if (
        !worker?.last_succeeded_at ||
        Date.now() - Date.parse(worker.last_succeeded_at) > 180000 ||
        worker.failures > 0
      )
        issues.push(`WORKER_UNHEALTHY:${name}`);
    }
    for (const [name, rows] of Object.entries(m.queues))
      if (
        rows.some(
          (row) =>
            row.status === "failed" ||
            Date.now() - Date.parse(row.oldest_at) > 180000,
        )
      )
        issues.push(`QUEUE_DELAYED:${name}`);
    if (m.stale_payments > 0) issues.push("PAYMENT_REVIEW_REQUIRED");
    if (
      m.memory_bytes >
      Number(process.env.HALL_MAX_API_MEMORY_BYTES || 2147483648)
    )
      issues.push("API_MEMORY_HIGH");
  } catch {
    issues.push("API_UNREACHABLE");
  }
  try {
    const r = await fetch(new URL("/api/health", process.env.HALL_WEB_ORIGIN), {
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) throw new Error();
  } catch {
    issues.push("WEB_UNREACHABLE");
  }
  const disk = await statfs(stateDir);
  if (disk.bavail / disk.blocks < 0.15) issues.push("DISK_SPACE_LOW");
  if (process.env.HALL_BACKUP_DIR) {
    const files = await readdir(process.env.HALL_BACKUP_DIR).catch(() => []);
    let latest = 0;
    for (const folder of files.filter((f) => /^hall-\d+-[a-f\d]+$/.test(f))) {
      try {
        const m = JSON.parse(
          await readFile(
            resolve(process.env.HALL_BACKUP_DIR, folder, "manifest.json"),
            "utf8",
          ),
        );
        latest = Math.max(latest, Date.parse(m.created_at));
      } catch {}
    }
    if (
      Date.now() - latest >
      Number(process.env.HALL_BACKUP_MAX_AGE_HOURS || 25) * 3600000
    )
      issues.push("BACKUP_OVERDUE");
  } else issues.push("BACKUP_MONITOR_NOT_CONFIGURED");
  return issues.sort();
}
async function alert(issues) {
  const local =
    process.env.NODE_ENV !== "production" && !process.env.HALL_SMTP_HOST;
  const recipient = local ? "venue@hall.example" : process.env.HALL_ALERT_EMAIL;
  if (
    !recipient ||
    (!local && (!process.env.HALL_SMTP_HOST || !process.env.HALL_MAIL_FROM))
  )
    throw new Error("Alert transport is not configured");
  const transport = nodemailer.createTransport({
    host: local ? "127.0.0.1" : process.env.HALL_SMTP_HOST,
    port: local ? 21025 : Number(process.env.HALL_SMTP_PORT || 587),
    secure: process.env.HALL_SMTP_SECURE === "true",
    requireTLS: !local,
    auth: process.env.HALL_SMTP_USER
      ? {
          user: process.env.HALL_SMTP_USER,
          pass: process.env.HALL_SMTP_PASSWORD,
        }
      : undefined,
    connectionTimeout: 10000,
    socketTimeout: 15000,
    logger: false,
    debug: false,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  try {
    await transport.sendMail({
      from: local ? "monitor@hall.example" : process.env.HALL_MAIL_FROM,
      to: recipient,
      subject: issues.length
        ? "Food hall: service attention required"
        : "Food hall: service recovered",
      text: `${new Date().toISOString()}\n${issues.join("\n") || "All monitored checks recovered."}\nFollow the pilot incident runbook. No order or payment changes were made.`,
    });
  } finally {
    transport.close();
  }
}
for (;;) {
  const issues = await inspect(),
    key = issues.join("|");
  console.log(
    JSON.stringify({
      event: "monitor.check",
      at: new Date().toISOString(),
      issues,
    }),
  );
  if (key !== state.key || (key && Date.now() - state.last_sent > 900000)) {
    try {
      await alert(issues);
      state = { key, last_sent: Date.now() };
      await writeFile(stateFile, JSON.stringify(state), { mode: 0o600 });
      console.log(JSON.stringify({ event: "monitor.alert_accepted", issues }));
    } catch {
      console.error(JSON.stringify({ event: "monitor.alert_failed", issues }));
      process.exitCode = 1;
    }
  }
  if (rehearsal || process.argv.includes("--once")) break;
  await sleep(30000);
}
