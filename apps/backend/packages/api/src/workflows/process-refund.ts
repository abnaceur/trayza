import {refundLedger} from "./ledger-posting";
import { randomUUID } from "node:crypto";
import {
  createStep,
  StepResponse,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { accessDb } from "../lib/staff-session";
import { attemptAdapter } from "../lib/payments/registry";
import { PaymentProviderError } from "../lib/payments/types";
import { sumMoney } from "../modules/hall-ordering/finance";
const step = createStep(
  "hall-process-refund",
  async (input: { refund_id: string }, { container }) => {
    const db = accessDb(container);
    const result = await db.transaction(async (trx) => {
      await trx.raw("select pg_advisory_xact_lock(hashtextextended(?,0))", [
        `refund-submit:${input.refund_id}`,
      ]);
      const refund = await trx("hall_refund")
        .where({ id: input.refund_id })
        .first();
      if (!refund) throw new Error("REFUND_NOT_FOUND");
      if (["succeeded", "failed", "review"].includes(refund.status))
        return { id: refund.id, status: refund.status };
      const attempt = await trx("hall_payment_attempt")
        .where({ id: refund.attempt_id })
        .first();
      let evidence;
      try {
        const adapter = await attemptAdapter(container, attempt);
        evidence = refund.external_id
          ? await adapter.getRefundStatus(refund, attempt)
          : await adapter.refundPayment(refund, attempt);
      } catch (e) {
        const code =
          e instanceof PaymentProviderError ? e.code : "PROVIDER_UNAVAILABLE";
        const status =
          code === "PROVIDER_IDEMPOTENCY_WINDOW_EXPIRED"
            ? "review"
            : "submitting";
        await trx("hall_refund")
          .where({ id: refund.id })
          .update({
            status,
            last_checked_at: new Date(),
            updated_at: new Date(),
          });
        await trx("hall_payment_audit").insert({
          id: `hpaudit_${randomUUID()}`,
          venue_id: refund.venue_id,
          refund_id: refund.id,
          actor_key: "system",
          event: "refund.submission_uncertain",
          reason: code,
        });
        return { id: refund.id, status };
      }
      if (
        evidence.refund_id !== refund.id ||
        evidence.charge_id !== attempt.external_id ||
        evidence.amount_fils !== refund.amount_fils ||
        evidence.currency !== "AED"
      ) {
        await trx("hall_refund")
          .where({ id: refund.id })
          .update({
            status: "review",
            last_checked_at: new Date(),
            updated_at: new Date(),
          });
        return { id: refund.id, status: "review" };
      }
      const order = await trx("hall_master_order")
        .where({ id: refund.master_id })
        .forUpdate()
        .first();
      await trx("hall_refund")
        .where({ id: refund.id })
        .update({
          external_id: evidence.external_id,
          status: evidence.status,
          verified_at: evidence.status === "succeeded" ? new Date() : null,
          last_checked_at: new Date(),
          version: refund.version + 1,
          updated_at: new Date(),
        });
      if (evidence.status === "succeeded") {
        const refunded = order.refunded_fils + refund.amount_fils;
        if (refunded > order.amount_fils)
          throw new Error("REFUND_EXCEEDS_CAPTURE");
        await trx("hall_master_order")
          .where({ id: order.id })
          .update({
            refunded_fils: refunded,
            refund_status: refunded === order.amount_fils ? "full" : "partial",
            version: order.version + 1,
            updated_at: new Date(),
          });
        for (const id of new Set<string>(
          refund.allocations.lines.map((l: any) => l.vendor_order_id),
        )) {
          const v = await trx("hall_vendor_order")
              .where({ id, master_id: order.id })
              .forUpdate()
              .first(),
            amount = sumMoney(
              refund.allocations.lines
                .filter((l: any) => l.vendor_order_id === id)
                .map((l: any) => l.amount_fils),
            );
          if (!v || v.refunded_fils + amount > v.total_fils)
            throw new Error("INVALID_REFUND_VENDOR");
          await trx("hall_vendor_order")
            .where({ id })
            .update({
              refunded_fils: v.refunded_fils + amount,
              version: v.version + 1,
              updated_at: new Date(),
            });
        }
        await refundLedger(trx, {...refund,external_id:evidence.external_id,verified_at:new Date()}, order);
      if (refund.configuration_id) {
          const c = await trx("hall_payment_configuration")
            .where({ id: refund.configuration_id })
            .forUpdate()
            .first();
          if (c.provider === "tap" && c.mode === "test")
            await trx("hall_payment_configuration")
              .where({ id: c.id })
              .update({
                checks: JSON.stringify({
                  ...c.checks,
                  sandbox_refund_verified: true,
                }),
                updated_at: new Date(),
              });
        }
      }
      await trx("hall_payment_audit").insert({
        id: `hpaudit_${randomUUID()}`,
        venue_id: refund.venue_id,
        refund_id: refund.id,
        attempt_id: attempt.id,
        actor_key: `provider:${refund.provider}`,
        event: `refund.${evidence.status}`,
        reason: "Provider refund evidence verified",
        metadata: JSON.stringify({ amount_fils: refund.amount_fils }),
      });
      return { id: refund.id, status: evidence.status };
    });
    return new StepResponse(result);
  },
);
export const processRefund = createWorkflow(
  { name: "hall-process-refund", store: false },
  function (input: { refund_id: string }) {
    return new WorkflowResponse(step(input));
  },
);
