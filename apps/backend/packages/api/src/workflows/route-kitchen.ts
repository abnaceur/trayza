import { randomUUID } from "node:crypto";
import {
  createStep,
  StepResponse,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { accessDb } from "../lib/staff-session";
const step = createStep(
  "hall-route-kitchen-outbox",
  async (input: { limit?: number }, { container }) => {
    const db = accessDb(container),
      limit = Math.min(100, Math.max(1, Math.floor(input.limit || 50)));
    let delivered = 0,
      failed = 0;
    for (let i = 0; i < limit; i++) {
      let eventId: string | undefined;
      try {
        const processed = await db.transaction(async (trx) => {
          const e = await trx("hall_outbox")
            .where({ status: "pending" })
            .where("available_at", "<=", new Date())
            .orderBy("available_at")
            .forUpdate()
            .skipLocked()
            .first();
          if (!e) return false;
          eventId = e.id;
          if (e.kind !== "vendor_order.created")
            throw new Error("UNKNOWN_EVENT");
          const order = await trx("hall_vendor_order")
            .where({ id: e.aggregate_id, venue_id: e.venue_id })
            .first();
          if (!order) throw new Error("ORDER_MISSING");
          const vendor = await trx("hall_vendor")
            .where({
              id: order.vendor_id,
              venue_id: order.venue_id,
              active: true,
            })
            .whereNull("deleted_at")
            .first();
          if (!vendor) throw new Error("DESTINATION_UNAVAILABLE");
          await trx("hall_kitchen_ticket")
            .insert({
              id: `hkt_${randomUUID()}`,
              vendor_order_id: order.id,
              venue_id: order.venue_id,
              vendor_id: order.vendor_id,
              routed_at: new Date(),
            })
            .onConflict("vendor_order_id")
            .ignore();
          await trx("hall_outbox")
            .where({ id: e.id })
            .update({
              status: "done",
              attempts: e.attempts + 1,
              processed_at: new Date(),
              error_code: null,
              updated_at: new Date(),
            });
          return true;
        });
        if (!processed) break;
        delivered++;
      } catch {
        if (!eventId) throw new Error("KITCHEN_ROUTING_STORAGE_UNAVAILABLE");
        await db.transaction(async (trx) => {
          const row = await trx("hall_outbox")
            .where({ id: eventId })
            .forUpdate()
            .first();
          if (!row || row.status !== "pending") return;
          const attempts = row.attempts + 1;
          await trx("hall_outbox")
            .where({ id: row.id })
            .update({
              attempts,
              status: attempts >= 8 ? "failed" : "pending",
              available_at: new Date(
                Date.now() + Math.min(300000, 1000 * 2 ** attempts),
              ),
              error_code: "KITCHEN_ROUTING_FAILED",
              updated_at: new Date(),
            });
          if (attempts >= 8)
            await trx("hall_order_audit").insert({
              id: `hoa_${randomUUID()}`,
              venue_id: row.venue_id,
              vendor_order_id: row.aggregate_id,
              actor_id: "worker",
              event: "kitchen.routing_failed",
              reason: "Retry limit reached; operator intervention required",
            });
        });
        failed++;
      }
    }
    return new StepResponse({ delivered, failed });
  },
);
export const routeKitchenOutbox = createWorkflow(
  { name: "hall-route-kitchen-outbox", store: false },
  function (input: { limit?: number }) {
    return new WorkflowResponse(step(input));
  },
);
