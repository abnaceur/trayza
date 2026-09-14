import { randomUUID } from "node:crypto";
import { z } from "zod";
import { createStep, createWorkflow, StepResponse, WorkflowResponse } from "@medusajs/framework/workflows-sdk";
import { MedusaError } from "@medusajs/framework/utils";
import { accessDb } from "../lib/staff-session";
import { loadPrincipal, forbidden } from "../lib/staff-access";
import { canAccess } from "../modules/hall-access/policy";
import { menuId } from "../lib/menu-schema";
import { menuReviewSnapshot, reviewChecks } from "../lib/menu-review";
import { payloadHash } from "../lib/canonical-json";
export const reviewMenuSchema = z.object({
  venue_id: menuId, vendor_id: menuId, key: z.string().uuid(), version: z.number().int().nonnegative(),
  action: z.enum(["submit", "approve", "reject"]), content_hash: z.string().regex(/^[a-f0-9]{64}$/),
  reason: z.string().trim().min(3).max(500), evidence_reference: z.string().trim().max(1000).default(""),
  checklist: z.record(z.enum(reviewChecks), z.boolean()).default({}),
}).strict();
type Input = { actorType: string; actorId: string; mfaVerified: boolean; data: z.infer<typeof reviewMenuSchema> };
const step = createStep("hall-review-menu", async (input: Input, { container }) => {
  const data = reviewMenuSchema.parse(input.data), actor = `${input.actorType}:${input.actorId}`;
  const result = await accessDb(container).transaction(async trx => {
    await trx.raw("select pg_advisory_xact_lock(hashtextextended(?,0))", [`hall-venue:${data.venue_id}`]);
    await trx.raw("select pg_advisory_xact_lock(hashtextextended(?,0))", [`hall-menu:${data.vendor_id}`]);
    const principal = await loadPrincipal(container, input.actorType, input.actorId, input.mfaVerified);
    if (!canAccess(principal, data.action === "submit" ? "menu.manage" : "venue.manage", {
      venueId: data.venue_id, vendorId: data.action === "submit" ? data.vendor_id : null,
    })) throw forbidden();
    if (!(await trx("hall_vendor").where({ id: data.vendor_id, venue_id: data.venue_id, active: true }).whereNull("deleted_at").first())) throw forbidden();
    const requestHash = payloadHash({ actor, ...data });
    const priorCommand = await trx("hall_command").where({ venue_id: data.venue_id, actor_id: actor, command_key: data.key }).first();
    if (priorCommand) {
      if (priorCommand.request_hash !== requestHash) throw new MedusaError(MedusaError.Types.CONFLICT, "IDEMPOTENCY_PAYLOAD_CHANGED");
      return priorCommand.result;
    }
    const review = await trx("hall_menu_review").where({ vendor_id: data.vendor_id }).first();
    const snapshot = await menuReviewSnapshot(trx, data.vendor_id);
    if ((review?.version ?? 0) !== data.version || snapshot.hash !== data.content_hash)
      throw new MedusaError(MedusaError.Types.CONFLICT, "MENU_CHANGED_REFRESH");
    if (data.action === "submit" && (!snapshot.itemCount || snapshot.pendingImports > 0 || data.evidence_reference.length < 10 || reviewChecks.some(key => data.checklist[key] !== true)))
      throw new MedusaError(MedusaError.Types.INVALID_DATA, "COMPLETE_REVIEW_CHECKLIST");
    if (data.action !== "submit" && (review?.status !== "submitted" || review.content_hash !== snapshot.hash || review.submitted_by === actor))
      throw new MedusaError(MedusaError.Types.CONFLICT, "INDEPENDENT_REVIEW_REQUIRED");
    const values = {
      status: data.action === "submit" ? "submitted" : data.action === "approve" ? "approved" : "rejected",
      version: data.version + 1, content_hash: snapshot.hash, review_note: data.reason, updated_at: new Date(),
      ...(data.action === "submit" ? { submitted_by: actor, reviewed_by: null, checklist: JSON.stringify(data.checklist), evidence_reference: data.evidence_reference } : { reviewed_by: actor }),
    };
    if (review) await trx("hall_menu_review").where({ id: review.id }).update(values);
    else await trx("hall_menu_review").insert({ id: `hmr_${randomUUID()}`, venue_id: data.venue_id, vendor_id: data.vendor_id, ...values });
    const result = { status: values.status, version: values.version };
    await trx("hall_operation_audit").insert({ id: `hoau_${randomUUID()}`, venue_id: data.venue_id, actor_id: actor, action: `menu.review.${data.action}`, target_id: data.vendor_id, reason: data.reason, detail: JSON.stringify({ content_hash: snapshot.hash }) });
    await trx("hall_command").insert({ id: `hcmd_${randomUUID()}`, venue_id: data.venue_id, actor_id: actor, command_key: data.key, request_hash: requestHash, result: JSON.stringify(result) });
    return result;
  });
  return new StepResponse(result);
});
export const reviewMenu = createWorkflow({ name: "hall-review-menu", store: false }, function(input: Input) { return new WorkflowResponse(step(input)); });
