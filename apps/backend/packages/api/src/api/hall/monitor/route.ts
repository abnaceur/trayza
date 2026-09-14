import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { accessDb } from "../../../lib/staff-session";
import { requestMetrics } from "../../../lib/observability";
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const db = accessDb(req.scope);
  const queues: Record<string, unknown> = {};
  for (const table of [
    "hall_outbox",
    "hall_payment_webhook",
    "hall_notification",
  ]) {
    queues[table] = await db(table)
      .whereNull("deleted_at")
      .whereIn("status", ["pending", "failed"])
      .select("status")
      .count("id as count")
      .min("created_at as oldest_at")
      .max("attempts as max_attempts")
      .groupBy("status");
  }
  const workers = await db("hall_worker_health").select("*");
  const payments = await db("hall_payment_attempt")
    .where({ status: "pending" })
    .where("created_at", "<", new Date(Date.now() - 900000))
    .count("id as count")
    .first();
  res.json({
    timestamp: new Date().toISOString(),
    uptime_seconds: Math.floor(process.uptime()),
    memory_bytes: process.memoryUsage().rss,
    requests: requestMetrics(),
    queues,
    workers,
    stale_payments: Number(payments?.count || 0),
  });
}
