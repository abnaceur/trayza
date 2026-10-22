import { randomUUID } from "node:crypto";
import { z } from "zod";
import { MedusaError } from "@medusajs/framework/utils";
import {
  createStep,
  StepResponse,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { accessDb } from "../lib/staff-session";
import { loadPrincipal, forbidden } from "../lib/staff-access";
import { canAccess } from "../modules/hall-access/policy";
import { payloadHash } from "../lib/canonical-json";
import { sumMoney } from "../modules/hall-ordering/finance";
export const refundSchema = z
  .object({
    master_id: z.string().max(100),
    key: z.string().uuid(),
    reason: z.string().trim().min(3).max(500),
    allocations: z
      .array(
        z
          .object({
            vendor_order_id: z.string().max(100),
            line_id: z.string().uuid(),
            amount_fils: z.number().int().positive().max(100000000),
          })
          .strict(),
      )
      .max(50),
    service_fee_fils: z.number().int().nonnegative().max(10000000).default(0),
  })
  .strict();
type Input = {
  actorType: string;
  actorId: string;
  mfaVerified: boolean;
  data: z.infer<typeof refundSchema>;
};
const step = createStep(
  "hall-request-refund",
  async (input: Input, { container }) => {
    const d = refundSchema.parse(input.data),
      db = accessDb(container),
      actor = `${input.actorType}:${input.actorId}`;
    const result = await db.transaction(async (trx) => {
      const order = await trx("hall_master_order")
        .where({ id: d.master_id })
        .forUpdate()
        .first();
      if (!order) throw forbidden();
      const principal = await loadPrincipal(
        container,
        input.actorType,
        input.actorId,
        input.mfaVerified,
      );
      if (
        !canAccess(principal, "refund.process", {
          venueId: order.venue_id,
          vendorId: null,
        })
      )
        throw forbidden();
      if (order.payment_status === "unpaid" || order.payment_method === "cashier")
        throw new MedusaError(MedusaError.Types.CONFLICT, "REFUND_AT_CASHIER_REQUIRED");
      const hash = payloadHash({ actor, ...d }),
        previous = await trx("hall_refund")
          .where({ master_id: order.id, command_key: d.key })
          .first();
      if (previous) {
        if (previous.request_hash !== hash)
          throw new MedusaError(
            MedusaError.Types.CONFLICT,
            "IDEMPOTENCY_PAYLOAD_CHANGED",
          );
        return { id: previous.id, status: previous.status };
      }
      const vendors = await trx("hall_vendor_order").where({
          master_id: order.id,
        }),
        reserved = await trx("hall_refund")
          .where({ master_id: order.id })
          .whereNot({ status: "failed" }),
        seen = new Set<string>();
      for (const a of d.allocations) {
        const v = vendors.find((v) => v.id === a.vendor_order_id),
          line = v?.lines.find((l: any) => l.line_id === a.line_id);
        if (!line || seen.has(a.line_id))
          throw new MedusaError(
            MedusaError.Types.INVALID_DATA,
            "INVALID_REFUND_ALLOCATION",
          );
        seen.add(a.line_id);
        const used = sumMoney(
          reserved.flatMap((r) =>
            r.allocations.lines
              .filter((l: any) => l.line_id === a.line_id)
              .map((l: any) => l.amount_fils),
          ),
        );
        if (used + a.amount_fils > line.total_fils)
          throw new MedusaError(
            MedusaError.Types.CONFLICT,
            "REFUND_EXCEEDS_REMAINING",
          );
      }
      if (
        sumMoney(reserved.map((r) => r.allocations.service_fee_fils || 0)) +
          d.service_fee_fils >
        order.quote.service_fee_fils
      )
        throw new MedusaError(
          MedusaError.Types.CONFLICT,
          "REFUND_EXCEEDS_REMAINING",
        );
      const amount = sumMoney([
        ...d.allocations.map((a) => a.amount_fils),
        d.service_fee_fils,
      ]);
      if (!amount)
        throw new MedusaError(
          MedusaError.Types.INVALID_DATA,
          "REFUND_AMOUNT_REQUIRED",
        );
      const attempt = await trx("hall_payment_attempt")
          .where({ id: order.attempt_id })
          .first(),
        id = `hr_${randomUUID()}`;
      await trx("hall_refund").insert({
        id,
        venue_id: order.venue_id,
        master_id: order.id,
        attempt_id: attempt.id,
        configuration_id: attempt.configuration_id,
        provider: attempt.provider,
        amount_fils: amount,
        allocations: JSON.stringify({
          lines: d.allocations,
          service_fee_fils: d.service_fee_fils,
        }),
        command_key: d.key,
        request_hash: hash,
        reason: d.reason,
        requested_by: actor,
      });
      await trx("hall_payment_audit").insert({
        id: `hpaudit_${randomUUID()}`,
        venue_id: order.venue_id,
        configuration_id: attempt.configuration_id,
        attempt_id: attempt.id,
        refund_id: id,
        actor_key: actor,
        event: "refund.requested",
        reason: d.reason,
        metadata: JSON.stringify({ amount_fils: amount }),
      });
      return { id, status: "requested" };
    });
    return new StepResponse(result);
  },
);
export const requestRefund = createWorkflow(
  { name: "hall-request-refund", store: false },
  function (input: Input) {
    return new WorkflowResponse(step(input));
  },
);
