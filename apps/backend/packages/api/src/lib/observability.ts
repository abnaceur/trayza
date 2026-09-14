import { randomUUID, timingSafeEqual } from "node:crypto";
import type {
  MedusaRequest,
  MedusaResponse,
  MedusaNextFunction,
} from "@medusajs/framework/http";
import type { MedusaContainer } from "@medusajs/framework/types";
import { accessDb } from "./staff-session";
const counters = {
  requests: 0,
  errors: 0,
  total_duration_ms: 0,
  buckets: [0, 0, 0, 0, 0, 0],
};
const bounds = [50, 100, 250, 1000, 5000, Infinity];
export const requestMetrics = () => ({
  ...counters,
  latency_bucket_upper_ms: bounds.map((n) => (Number.isFinite(n) ? n : null)),
  buckets: [...counters.buckets],
});
export function observeRequest(
  req: MedusaRequest,
  res: MedusaResponse,
  next: MedusaNextFunction,
) {
  const start = performance.now(),
    id = randomUUID();
  res.setHeader("X-Request-ID", id);
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.once("finish", () => {
    const duration = Math.round(performance.now() - start);
    counters.requests++;
    counters.total_duration_ms += duration;
    if (res.statusCode >= 500) counters.errors++;
    bounds.forEach((bound, index) => {
      if (duration <= bound) counters.buckets[index]++;
    });
    // No request URL, query, headers, body or provider response is logged.
    if (process.env.NODE_ENV === "production")
      process.stdout.write(
        JSON.stringify({
          event: "hall.request",
          request_id: id,
          method: req.method,
          status: res.statusCode,
          duration_ms: duration,
        }) + "\n",
      );
  });
  next();
}
export function requireMonitor(
  req: MedusaRequest,
  res: MedusaResponse,
  next: MedusaNextFunction,
) {
  const secret = process.env.HALL_MONITOR_TOKEN || "",
    supplied = String(req.headers.authorization || "").replace(/^Bearer /, "");
  if (
    secret.length < 32 ||
    Buffer.byteLength(supplied) !== Buffer.byteLength(secret) ||
    !timingSafeEqual(Buffer.from(supplied), Buffer.from(secret))
  ) {
    res.status(401).json({ message: "MONITOR_AUTH_REQUIRED" });
    return;
  }
  next();
}
export function blockNativeStore(
  _req: MedusaRequest,
  res: MedusaResponse,
  next: MedusaNextFunction,
) {
  if (process.env.NODE_ENV === "production") {
    res.status(404).json({ message: "NOT_FOUND" });
    return;
  }
  next();
}
export async function observedJob(
  container: MedusaContainer,
  name: string,
  run: () => Promise<unknown>,
) {
  const db = accessDb(container),
    start = Date.now();
  await db("hall_worker_health")
    .insert({ name, last_started_at: new Date() })
    .onConflict("name")
    .merge({ last_started_at: new Date() });
  try {
    await run();
    await db("hall_worker_health")
      .where({ name })
      .update({
        last_succeeded_at: new Date(),
        duration_ms: Date.now() - start,
        failures: 0,
      });
  } catch {
    await db("hall_worker_health")
      .where({ name })
      .update({
        last_failed_at: new Date(),
        duration_ms: Date.now() - start,
        failures: db.raw("failures + 1"),
      });
    container.resolve("logger").error(`Hall background job failed: ${name}`);
  }
}
