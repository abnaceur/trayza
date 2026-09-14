import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { MedusaError } from "@medusajs/framework/utils";
import { createStep, createWorkflow, StepResponse, WorkflowResponse } from "@medusajs/framework/workflows-sdk";
import { accessDb } from "../lib/staff-session";
import { loadPrincipal, forbidden } from "../lib/staff-access";
import { canAccess } from "../modules/hall-access/policy";
import { payloadHash } from "../lib/canonical-json";

export const createHallSchema = z.object({
  key: z.string().uuid(), name: z.string().trim().min(1).max(100),
  name_ar: z.string().trim().min(1).max(100),
  reason: z.string().trim().min(3).max(500),
}).strict();
type Input = { actorType: string; actorId: string; mfaVerified: boolean; data: z.infer<typeof createHallSchema> };
const step = createStep("hall-create-venue", async (input: Input, { container }) => {
  const data = createHallSchema.parse(input.data);
  const principal = await loadPrincipal(container, input.actorType, input.actorId, input.mfaVerified);
  if (!canAccess(principal, "platform.manage", { venueId: null, vendorId: null })) throw forbidden();
  const actor = `${input.actorType}:${input.actorId}`;
  const id = `hall_${createHash("sha256").update(`${actor}:${data.key}`).digest("hex").slice(0,24)}`;
  const hash = payloadHash({ actor, ...data });
  const result = await accessDb(container).transaction(async (trx) => {
    await trx.raw("select pg_advisory_xact_lock(hashtextextended(?,0))", [`hall-venue:${id}`]);
    const old = await trx("hall_command").where({ venue_id: id, actor_id: actor, command_key: data.key }).first();
    if (old) {
      if (old.request_hash !== hash) throw new MedusaError(MedusaError.Types.CONFLICT, "IDEMPOTENCY_PAYLOAD_CHANGED");
      return old.result;
    }
    // Draft creation never enables discovery, checkout or payment collection.
    await trx("hall_venue").insert({ id, name: data.name, active: false });
    await trx("hall_venue_profile").insert({ id: `hvp_${randomUUID()}`, venue_id: id, name_ar: data.name_ar, ordering_open: false });
    const result = { id, active: false, ordering_open: false };
    await trx("hall_operation_audit").insert({
      id: `hoau_${randomUUID()}`, venue_id: id, actor_id: actor,
      action: "venue.create", target_id: id, reason: data.reason, detail: JSON.stringify(result),
    });
    await trx("hall_command").insert({
      id: `hcmd_${randomUUID()}`, venue_id: id, actor_id: actor,
      command_key: data.key, request_hash: hash, result: JSON.stringify(result),
    });
    return result;
  });
  return new StepResponse(result);
});
export const createHall = createWorkflow({ name: "hall-create-venue", store: false }, function (input: Input) {
  return new WorkflowResponse(step(input));
});
