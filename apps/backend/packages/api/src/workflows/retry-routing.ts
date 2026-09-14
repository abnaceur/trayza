import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  createStep,
  StepResponse,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { MedusaError } from "@medusajs/framework/utils";
import { accessDb } from "../lib/staff-session";
import { loadPrincipal, forbidden } from "../lib/staff-access";
import { canAccess } from "../modules/hall-access/policy";
import { payloadHash } from "../lib/canonical-json";
export const retrySchema = z
  .object({
    id: z.string().min(1).max(100),
    key: z.string().uuid(),
    attempts: z.number().int().nonnegative(),
    reason: z.string().trim().min(3).max(500),
  })
  .strict();
type Input = {
  actorType: string;
  actorId: string;
  mfaVerified: boolean;
  data: z.infer<typeof retrySchema>;
};
const step = createStep(
  "hall-retry-routing",
  async (input: Input, { container }) => {
    const d = retrySchema.parse(input.data),
      db = accessDb(container);
    const result = await db.transaction(async (trx) => {
      const e = await trx("hall_outbox")
        .where({ id: d.id })
        .forUpdate()
        .first();
      if (!e) throw forbidden();
      const p = await loadPrincipal(
        container,
        input.actorType,
        input.actorId,
        input.mfaVerified,
      );
      if (
        !canAccess(p, "orders.correct", { venueId: e.venue_id, vendorId: null })
      )
        throw forbidden();
      const hash = payloadHash({ actor: input.actorId, ...d }),
        old = await trx("hall_order_command")
          .where({ scope_id: e.id, command_key: d.key })
          .first();
      if (old) {
        if (old.request_hash !== hash)
          throw new MedusaError(
            MedusaError.Types.CONFLICT,
            "IDEMPOTENCY_PAYLOAD_CHANGED",
          );
        return old.result;
      }
      if (e.status === "done" || e.attempts !== d.attempts)
        throw new MedusaError(
          MedusaError.Types.CONFLICT,
          "ROUTING_EVENT_CHANGED",
        );
      await trx("hall_outbox")
        .where({ id: e.id })
        .update({
          status: "pending",
          attempts: 0,
          available_at: new Date(),
          error_code: null,
          updated_at: new Date(),
        });
      await trx("hall_order_audit").insert({
        id: `hoa_${randomUUID()}`,
        venue_id: e.venue_id,
        vendor_order_id: e.aggregate_id,
        actor_id: `${input.actorType}:${input.actorId}`,
        event: "kitchen.routing_retried",
        reason: d.reason,
        metadata: JSON.stringify({ previous_attempts: e.attempts }),
      });
      const result = { id: e.id, status: "pending" };
      await trx("hall_order_command").insert({
        id: `hoc_${randomUUID()}`,
        scope_id: e.id,
        command_key: d.key,
        request_hash: hash,
        result: JSON.stringify(result),
      });
      return result;
    });
    return new StepResponse(result);
  },
);
export const retryKitchenRouting = createWorkflow(
  { name: "hall-retry-kitchen-routing", store: false },
  function (input: Input) {
    return new WorkflowResponse(step(input));
  },
);
