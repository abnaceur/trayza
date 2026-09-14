import { captureLedger } from "./ledger-posting";
import { randomUUID } from "node:crypto";
import {
  createStep,
  StepResponse,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { accessDb } from "../lib/staff-session";
import { attemptAdapter } from "../lib/payments/registry";
import { sumMoney } from "../modules/hall-ordering/finance";
import type { CartQuote } from "../modules/hall-ordering/types";
const step = createStep(
  "hall-confirm-payment",
  async (input: { attempt_id: string }, { container }) => {
    const db = accessDb(container),
      attempt = await db("hall_payment_attempt")
        .where({ id: input.attempt_id })
        .first();
    if (!attempt) throw new Error("PAYMENT_NOT_FOUND");
    const evidence = await (
      await attemptAdapter(container, attempt)
    ).verifyPayment(attempt);
    const result = await db.transaction(async (trx) => {
      const a = await trx("hall_payment_attempt")
        .where({ id: attempt.id })
        .forUpdate()
        .first();
      const existing = await trx("hall_master_order")
        .where({ attempt_id: a.id })
        .first();
      if (existing)
        return {
          status: "captured",
          order_id: existing.id,
          number: existing.number,
        };
      const audit = async (
        event: string,
        reason: string,
        metadata: Record<string, unknown> = {},
      ) =>
        trx("hall_order_audit").insert({
          id: `hoa_${randomUUID()}`,
          venue_id: a.venue_id,
          attempt_id: a.id,
          actor_id: `provider:${a.provider}`,
          metadata: JSON.stringify(metadata),
          event,
          reason,
        });
      if (
        evidence.attempt_id !== a.id ||
        evidence.external_id !== a.external_id ||
        evidence.amount_fils !== a.amount_fils ||
        evidence.currency !== "AED"
      ) {
        if (a.status !== "review")
          await audit(
            "payment.verification_failed",
            "Provider amount, currency or reference mismatch",
          );
        await trx("hall_payment_attempt").where({ id: a.id }).update({
          status: "review",
          last_checked_at: new Date(),
          updated_at: new Date(),
        });
        return { status: "review", order_id: null };
      }
      if (evidence.status !== "captured") {
        // An ambiguous or pending provider response never unlocks a cart for another charge.
        if (
          ["failed", "cancelled"].includes(evidence.status) &&
          !["captured", "review"].includes(a.status)
        ) {
          if (a.status !== evidence.status)
            await audit(
              `payment.${evidence.status}`,
              "Provider verified terminal non-capture",
              { failure_kind: evidence.failure_kind || "unknown" },
            );
          await trx("hall_payment_attempt")
            .where({ id: a.id })
            .update({
              status: evidence.status,
              last_checked_at: new Date(),
              version: a.version + 1,
              updated_at: new Date(),
            });
          await trx("hall_guest_cart")
            .where({ id: a.cart_id, status: "locked" })
            .update({
              status: "open",
              version: trx.raw("version + 1"),
              terms_accepted_at: null,
              terms_version: null,
              updated_at: new Date(),
            });
        }
        return { status: evidence.status, order_id: null };
      }
      // A provider reversing a previously terminal failure requires operator review: a retry may exist.
      if (["failed", "cancelled", "review"].includes(a.status)) {
        await audit(
          "payment.late_capture_review",
          "Capture after terminal or disputed verification",
        );
        return { status: "review", order_id: null };
      }
      const snapshot = a.snapshot,
        quote = snapshot.quote as CartQuote;
      if (
        !quote.lines.length ||
        !quote.vendors.length ||
        quote.vendors.length > 5 ||
        !quote.valid ||
        quote.currency !== "AED" ||
        sumMoney([
          sumMoney(quote.lines.map((l) => l.total_fils)),
          quote.service_fee_fils,
        ]) !== a.amount_fils ||
        new Set(quote.vendors.map((v) => v.id)).size !== quote.vendors.length
      )
        throw new Error("INVALID_CHECKOUT_SNAPSHOT");
      for (const vendor of quote.vendors) {
        const lines = quote.lines.filter((l) => l.vendor_id === vendor.id);
        if (
          !lines.length ||
          sumMoney(lines.map((l) => l.total_fils)) !== vendor.total_fils
        )
          throw new Error("INVALID_VENDOR_SNAPSHOT");
      }
      if (
        quote.lines.some(
          (l) => !quote.vendors.some((v) => v.id === l.vendor_id),
        )
      )
        throw new Error("UNROUTABLE_CHECKOUT");
      const paidAt = new Date(evidence.captured_at || "");
      if (!Number.isFinite(paidAt.getTime()))
        throw new Error("CAPTURE_TIMESTAMP_REQUIRED");
      await trx("hall_payment_attempt")
        .where({ id: a.id })
        .update({
          status: "captured",
          captured_at: paidAt,
          last_checked_at: new Date(),
          version: a.version + 1,
          updated_at: new Date(),
        });
      const id = `hmo_${randomUUID()}`,
        seq = await trx.raw("select nextval('hall_order_number_seq') as n"),
        number = String(seq.rows[0].n);
      await trx("hall_master_order").insert({
        id,
        number,
        cart_id: a.cart_id,
        attempt_id: a.id,
        venue_id: a.venue_id,
        session_id: a.session_id,
        table_id: snapshot.table.id,
        table_label: snapshot.table.label,
        table_label_ar: snapshot.table.label_ar,
        fulfillment: quote.fulfillment,
        amount_fils: a.amount_fils,
        quote: JSON.stringify(quote),
        guest_details: JSON.stringify(snapshot.guest),
        paid_at: paidAt,
        scanned_at: snapshot.scanned_at,
      });
      for (const v of quote.vendors) {
        const orderId = `hvo_${randomUUID()}`;
        await trx("hall_vendor_order").insert({
          id: orderId,
          master_id: id,
          venue_id: a.venue_id,
          vendor_id: v.id,
          vendor_name: v.name,
          vendor_name_ar: v.name_ar,
          lines: JSON.stringify(
            quote.lines.filter((l) => l.vendor_id === v.id),
          ),
          total_fils: v.total_fils,
          prep_minutes: v.prep_minutes,
        });
        await trx("hall_outbox").insert({
          id: `hob_${randomUUID()}`,
          venue_id: a.venue_id,
          aggregate_id: orderId,
          kind: "vendor_order.created",
          available_at: new Date(),
        });
        await trx("hall_order_audit").insert({
          id: `hoa_${randomUUID()}`,
          venue_id: a.venue_id,
          master_id: id,
          vendor_order_id: orderId,
          attempt_id: a.id,
          actor_id: "system",
          event: "vendor_order.created",
          after_state: "NEW",
          reason: "Paid checkout split by vendor",
        });
      }
      await trx("hall_guest_cart")
        .where({ id: a.cart_id })
        .update({
          status: "converted",
          version: trx.raw("version + 1"),
          updated_at: new Date(),
        });
      await trx("hall_order_audit").insert({
        id: `hoa_${randomUUID()}`,
        venue_id: a.venue_id,
        master_id: id,
        attempt_id: a.id,
        actor_id: `provider:${a.provider}`,
        event: "payment.succeeded",
        after_state: "PAID",
        reason: "Captured amount and references verified",
      });
      await captureLedger(
        trx,
        await trx("hall_master_order").where({ id }).first(),
        a,
      );
      return { status: "captured", order_id: id, number };
    });
    return new StepResponse(result);
  },
);
/** Receives an attempt ID only. Provider verification, never caller-supplied status, authorizes creation. */
export const confirmPayment = createWorkflow(
  { name: "hall-confirm-payment", store: false },
  function (input: { attempt_id: string }) {
    return new WorkflowResponse(step(input));
  },
);
