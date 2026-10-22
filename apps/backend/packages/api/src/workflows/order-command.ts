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
import { canAccess, type Permission } from "../modules/hall-access/policy";
import {
  validateTransition,
  masterState,
  vendorStates,
  type VendorState,
} from "../lib/order-state";
import { payloadHash } from "../lib/canonical-json";
export const orderCommandSchema = z
  .object({
    id: z.string().min(1).max(100),
    key: z.string().uuid(),
    version: z.number().int().positive(),
    reason: z.string().trim().min(3).max(500),
    command: z.discriminatedUnion("action", [
      z
        .object({
          action: z.literal("transition"),
          status: z.enum(vendorStates),
        })
        .strict(),
      z
        .object({
          action: z.literal("estimate"),
          minutes: z.number().int().min(1).max(180),
        })
        .strict(),
    ]),
  })
  .strict();
type Input = {
  actorType: string;
  actorId: string;
  mfaVerified: boolean;
  data: z.infer<typeof orderCommandSchema>;
};
const conflict = (code: string) =>
  new MedusaError(MedusaError.Types.CONFLICT, code);
const step = createStep(
  "hall-order-command",
  async (input: Input, { container }) => {
    const parsed = orderCommandSchema.safeParse(input.data);
    if (!parsed.success)
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "INVALID_ORDER_COMMAND",
      );
    const d = parsed.data,
      db = accessDb(container);
    const result = await db.transaction(async (trx) => {
      const ref = await trx("hall_vendor_order").where({ id: d.id }).first();
      if (!ref) throw forbidden();
      const master = await trx("hall_master_order")
          .where({ id: ref.master_id })
          .forUpdate()
          .first(),
        order = await trx("hall_vendor_order")
          .where({ id: d.id })
          .forUpdate()
          .first();
      const principal = await loadPrincipal(
          container,
          input.actorType,
          input.actorId,
          input.mfaVerified,
        ),
        scope = { venueId: order.venue_id, vendorId: order.vendor_id };
      const c = d.command;
      let permission: Permission = "kitchen.update";
      if (c.action === "transition") {
        if (c.status === "CANCELLED") permission = "orders.correct";
        if (
          (c.status === "READY" && order.status === "OUT_FOR_TABLE_DELIVERY") ||
          c.status === "OUT_FOR_TABLE_DELIVERY"
        )
          permission = "fulfillment.claim";
        if (c.status === "DELIVERED") permission = "fulfillment.deliver";
      }
      if (!canAccess(principal, permission, scope)) throw forbidden();
      const hash = payloadHash({
          actor_type: input.actorType,
          actor_id: input.actorId,
          ...d,
        }),
        old = await trx("hall_order_command")
          .where({ scope_id: order.id, command_key: d.key })
          .first();
      if (old) {
        if (old.request_hash !== hash)
          throw conflict("IDEMPOTENCY_PAYLOAD_CHANGED");
        return old.result;
      }
      if (order.version !== d.version) throw conflict("ORDER_CHANGED_REFRESH");
      const now = new Date(),
        values: any = { version: order.version + 1, updated_at: now };
      let event = "vendor_order.estimate_updated";
      if (c.action === "estimate") {
        if (
          ["DELIVERED", "COLLECTED", "REJECTED", "CANCELLED"].includes(
            order.status,
          )
        )
          throw conflict("INVALID_ORDER_TRANSITION");
        values.prep_minutes = c.minutes;
      } else {
        try {
          validateTransition(order.status, c.status, master.fulfillment);
        } catch (e) {
          throw conflict((e as Error).message);
        }
        const actorKey = `${input.actorType}:${input.actorId}`;
        if (
          order.status === "OUT_FOR_TABLE_DELIVERY" &&
          order.claimed_by !== actorKey &&
          !canAccess(principal, "orders.correct", scope)
        )
          throw conflict("ORDER_CLAIMED_BY_ANOTHER_RUNNER");
        values.status = c.status;
        event = `vendor_order.${c.status.toLowerCase()}`;
        if (c.status === "ACCEPTED") values.accepted_at = now;
        if (c.status === "PREPARING") values.preparing_at = now;
        if (c.status === "READY") values.ready_at = order.ready_at || now;
        if (c.status === "OUT_FOR_TABLE_DELIVERY") {
          values.claimed_by = actorKey;
          values.claimed_at = now;
        }
        if (order.status === "OUT_FOR_TABLE_DELIVERY" && c.status === "READY") {
          values.claimed_by = null;
          values.claimed_at = null;
        }
        if (["DELIVERED", "COLLECTED"].includes(c.status))
          values.fulfilled_at = now;
      }
      await trx("hall_vendor_order").where({ id: order.id }).update(values);
      const all = await trx("hall_vendor_order")
        .where({ master_id: master.id })
        .select("status");
      const aggregate = masterState(all.map((r) => r.status as VendorState));
      const state = aggregate === "PAID" && master.payment_status === "unpaid" ? "PLACED" : aggregate;
      await trx("hall_master_order")
        .where({ id: master.id })
        .update({
          status: state,
          version: master.version + 1,
          updated_at: now,
        });
      if (master.payment_method === "cashier" && master.payment_status === "unpaid" && all.every(r => ["CANCELLED", "REJECTED"].includes(r.status)))
        await trx("hall_payment_attempt").where({id:master.attempt_id,provider:"cashier",status:"pending"}).update({status:"cancelled",updated_at:now});
      await trx("hall_order_audit").insert({
        id: `hoa_${randomUUID()}`,
        venue_id: order.venue_id,
        master_id: master.id,
        vendor_order_id: order.id,
        actor_id: `${input.actorType}:${input.actorId}`,
        event,
        before_state: order.status,
        after_state: values.status || order.status,
        reason: d.reason,
        metadata: JSON.stringify({
          ...(c.action === "estimate" ? { minutes: c.minutes } : {}),
          manual_intervention: canAccess(principal, "orders.correct", {
            venueId: order.venue_id,
            vendorId: null,
          }),
        }),
      });
      if (
        master.payment_status !== "unpaid" &&
        c.action === "transition" &&
        ["REJECTED", "CANCELLED"].includes(c.status)
      ) {
        await trx("hall_refund_request").insert({
          id: `hrr_${randomUUID()}`,
          venue_id: order.venue_id,
          vendor_id: order.vendor_id,
          vendor_order_id: order.id,
          master_id: master.id,
          requested_by: `${input.actorType}:${input.actorId}`,
          reason: d.reason,
        });
        await trx("hall_order_audit").insert({
          id: `hoa_${randomUUID()}`,
          venue_id: order.venue_id,
          master_id: master.id,
          vendor_order_id: order.id,
          actor_id: `${input.actorType}:${input.actorId}`,
          event: "refund.requested",
          reason: d.reason,
        });
      }
      const result = {
        id: order.id,
        version: values.version,
        status: values.status || order.status,
        master_status: state,
      };
      await trx("hall_order_command").insert({
        id: `hoc_${randomUUID()}`,
        scope_id: order.id,
        command_key: d.key,
        request_hash: hash,
        result: JSON.stringify(result),
      });
      return result;
    });
    return new StepResponse(result);
  },
);
export const applyOrderCommand = createWorkflow(
  { name: "hall-apply-order-command", store: false },
  function (input: Input) {
    return new WorkflowResponse(step(input));
  },
);
