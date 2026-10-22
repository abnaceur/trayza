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
import {
  masterState,
  validateTransition,
  type VendorState,
} from "../lib/order-state";
import { payloadHash } from "../lib/canonical-json";
export const runnerSchema = z
  .object({
    master_id: z.string().min(1).max(100),
    key: z.string().uuid(),
    action: z.enum(["claim", "deliver", "release", "issue"]),
    items: z
      .array(
        z
          .object({
            id: z.string().max(100),
            version: z.number().int().positive(),
          })
          .strict(),
      )
      .max(5),
    reason: z.string().trim().min(3).max(500),
  })
  .strict()
  .refine(
    (d) =>
      new Set(d.items.map((i) => i.id)).size === d.items.length &&
      (d.action === "issue" || d.items.length > 0),
  );
type Input = {
  actorType: string;
  actorId: string;
  mfaVerified: boolean;
  data: z.infer<typeof runnerSchema>;
};
const conflict = (code: string) =>
  new MedusaError(MedusaError.Types.CONFLICT, code);
const step = createStep(
  "hall-runner-command",
  async (input: Input, { container }) => {
    const d = runnerSchema.parse(input.data),
      db = accessDb(container);
    const result = await db.transaction(async (trx) => {
      const master = await trx("hall_master_order")
        .where({ id: d.master_id })
        .forUpdate()
        .first();
      if (!master) throw forbidden();
      const p = await loadPrincipal(
          container,
          input.actorType,
          input.actorId,
          input.mfaVerified,
        ),
        scope = { venueId: master.venue_id, vendorId: null };
      if (
        !canAccess(
          p,
          d.action === "deliver" ? "fulfillment.deliver" : "fulfillment.claim",
          scope,
        )
      )
        throw forbidden();
      if (master.fulfillment !== "table_delivery")
        throw conflict("INVALID_FULFILLMENT_TRANSITION");
      const actor = `${input.actorType}:${input.actorId}`,
        hash = payloadHash({ actor, ...d }),
        old = await trx("hall_order_command")
          .where({ scope_id: master.id, command_key: d.key })
          .first();
      if (old) {
        if (old.request_hash !== hash)
          throw conflict("IDEMPOTENCY_PAYLOAD_CHANGED");
        return old.result;
      }
      const now = new Date();
      if (d.action === "issue") {
        await trx("hall_fulfillment_issue").insert({
          id: `hfi_${randomUUID()}`,
          master_id: master.id,
          venue_id: master.venue_id,
          actor_key: actor,
          reason: d.reason,
        });
      } else {
        const rows = await trx("hall_vendor_order")
          .where({ master_id: master.id })
          .whereIn(
            "id",
            d.items.map((i) => i.id),
          )
          .forUpdate();
        if (rows.length !== d.items.length) throw forbidden();
        const next =
          d.action === "claim"
            ? "OUT_FOR_TABLE_DELIVERY"
            : d.action === "deliver"
              ? "DELIVERED"
              : "READY";
        for (const row of rows) {
          if (row.version !== d.items.find((i) => i.id === row.id)!.version)
            throw conflict("ORDER_CHANGED_REFRESH");
          if (
            d.action !== "claim" &&
            row.claimed_by !== actor &&
            !canAccess(p, "orders.correct", scope)
          )
            throw conflict("ORDER_CLAIMED_BY_ANOTHER_RUNNER");
          if (d.action === "release" && row.status !== "OUT_FOR_TABLE_DELIVERY")
            throw conflict("INVALID_ORDER_TRANSITION");
          try {
            validateTransition(row.status, next, master.fulfillment);
          } catch (e) {
            throw conflict((e as Error).message);
          }
          await trx("hall_vendor_order")
            .where({ id: row.id })
            .update({
              status: next,
              version: row.version + 1,
              updated_at: now,
              ...(d.action === "claim"
                ? { claimed_by: actor, claimed_at: now }
                : d.action === "release"
                  ? { claimed_by: null, claimed_at: null }
                  : { fulfilled_at: now }),
            });
          await trx("hall_order_audit").insert({
            id: `hoa_${randomUUID()}`,
            venue_id: master.venue_id,
            master_id: master.id,
            vendor_order_id: row.id,
            actor_id: actor,
            event: `fulfillment.${d.action}`,
            before_state: row.status,
            after_state: next,
            reason: d.reason,
          });
        }
      }
      const all = await trx("hall_vendor_order")
          .where({ master_id: master.id })
          .select("status"),
        aggregate = masterState(all.map((r) => r.status as VendorState)),
        state = master.payment_status === "unpaid" && aggregate === "PAID" ? "PLACED" : aggregate;
      await trx("hall_master_order")
        .where({ id: master.id })
        .update({
          status: state,
          version: master.version + 1,
          updated_at: now,
        });
      const result = { master_id: master.id, status: state };
      await trx("hall_order_command").insert({
        id: `hoc_${randomUUID()}`,
        scope_id: master.id,
        command_key: d.key,
        request_hash: hash,
        result: JSON.stringify(result),
      });
      if (d.action === "issue")
        await trx("hall_order_audit").insert({
          id: `hoa_${randomUUID()}`,
          venue_id: master.venue_id,
          master_id: master.id,
          actor_id: actor,
          event: "fulfillment.issue",
          reason: d.reason,
        });
      return result;
    });
    return new StepResponse(result);
  },
);
export const runnerCommand = createWorkflow(
  { name: "hall-runner-command", store: false },
  function (input: Input) {
    return new WorkflowResponse(step(input));
  },
);
