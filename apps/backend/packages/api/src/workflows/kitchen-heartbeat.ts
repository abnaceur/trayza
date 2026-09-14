import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  createStep,
  StepResponse,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { accessDb } from "../lib/staff-session";
import { loadPrincipal, forbidden } from "../lib/staff-access";
import { canAccess } from "../modules/hall-access/policy";
export const heartbeatSchema = z
  .object({
    venue_id: z.string().min(1).max(100),
    vendor_id: z.string().min(1).max(100),
    device_key: z.string().uuid(),
    label: z.string().trim().min(1).max(80),
    seen: z.array(z.string().max(100)).max(100),
  })
  .strict();
type Input = {
  actorType: string;
  actorId: string;
  mfaVerified: boolean;
  data: z.infer<typeof heartbeatSchema>;
};
const step = createStep(
  "hall-kitchen-heartbeat",
  async (input: Input, { container }) => {
    const d = heartbeatSchema.parse(input.data),
      p = await loadPrincipal(
        container,
        input.actorType,
        input.actorId,
        input.mfaVerified,
      );
    if (
      !canAccess(p, "kitchen.read", {
        venueId: d.venue_id,
        vendorId: d.vendor_id,
      })
    )
      throw forbidden();
    const result = await accessDb(container).transaction(async (trx) => {
      const actor_key = `${input.actorType}:${input.actorId}`,
        old = await trx("hall_kitchen_device")
          .where({
            vendor_id: d.vendor_id,
            device_key: d.device_key,
            actor_key,
          })
          .first();
      if (old?.revoked_at) throw forbidden();
      await trx("hall_kitchen_device")
        .insert({
          id: `hkd_${randomUUID()}`,
          venue_id: d.venue_id,
          vendor_id: d.vendor_id,
          device_key: d.device_key,
          actor_key,
          label: d.label,
          last_seen_at: new Date(),
        })
        .onConflict(["vendor_id", "device_key", "actor_key"])
        .merge({
          last_seen_at: new Date(),
          label: d.label,
          updated_at: new Date(),
        });
      await trx("hall_kitchen_ticket")
        .where({ venue_id: d.venue_id, vendor_id: d.vendor_id })
        .whereIn("vendor_order_id", d.seen)
        .whereNull("seen_at")
        .update({ seen_at: new Date(), updated_at: new Date() });
      const settings = await trx("hall_operational_settings")
        .where({ venue_id: d.venue_id })
        .first();
      const test = await trx("hall_operation_audit")
        .where({ venue_id: d.venue_id, action: "operations.test_notification" })
        .whereRaw("detail->>'vendor_id'=?", [d.vendor_id])
        .where("created_at", ">", new Date(Date.now() - 120000))
        .orderBy("created_at", "desc")
        .first();
      return {
        server_time: new Date().toISOString(),
        test_event: test?.id || null,
        acknowledgement_seconds: settings?.acknowledgement_seconds || 60,
        late_seconds: settings?.late_seconds || 300,
      };
    });
    return new StepResponse(result);
  },
);
export const kitchenHeartbeat = createWorkflow(
  { name: "hall-kitchen-heartbeat", store: false },
  function (input: Input) {
    return new WorkflowResponse(step(input));
  },
);
