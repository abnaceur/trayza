import { randomUUID } from "node:crypto";
import {
  createStep,
  StepResponse,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { accessDb } from "../lib/staff-session";
import { sumMoney } from "../modules/hall-ordering/finance";
import { routeKitchenOutbox } from "./route-kitchen";

const step = createStep(
  "hall-place-cashier-order",
  async (input: { attempt_id: string }, { container }) => {
    const db = accessDb(container);
    const result = await db.transaction(async (trx) => {
      const a = await trx("hall_payment_attempt")
        .where({ id: input.attempt_id })
        .forUpdate()
        .first();
      if (!a || a.provider !== "cashier")
        throw new Error("CASHIER_ATTEMPT_REQUIRED");
      const prior = await trx("hall_master_order")
        .where({ attempt_id: a.id })
        .first();
      if (prior)
        return {
          id: a.id,
          provider: "cashier",
          status: a.status,
          order_id: prior.id,
          number: prior.number,
          amount_fils: a.amount_fils,
          checkout_url: null,
        };
      if (a.status !== "pending")
        throw new Error("CASHIER_ATTEMPT_NOT_PENDING");
      const s = a.snapshot,
        q = s.quote;
      if (
        q.payment_method !== "cashier" ||
        !q.valid ||
        !q.lines.length ||
        q.vendors.length !== 1 ||
        q.currency !== "AED" ||
        q.service_fee_fils !== 0 ||
        sumMoney(q.lines.map((l: any) => l.total_fils)) !== a.amount_fils ||
        q.total_fils !== a.amount_fils ||
        q.lines.some(
          (l: any) => l.vendor_id !== q.vendors[0].id || l.issues.length,
        )
      )
        throw new Error("INVALID_CASHIER_SNAPSHOT");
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
        table_id: s.table.id,
        table_label: s.table.label,
        table_label_ar: s.table.label_ar,
        fulfillment: q.fulfillment,
        amount_fils: a.amount_fils,
        quote: JSON.stringify(q),
        guest_details: JSON.stringify(s.guest),
        scanned_at: s.scanned_at,
        paid_at: null,
        payment_status: "unpaid",
        payment_method: "cashier",
        status: "PLACED",
      });
      const v = q.vendors[0],
        vendorOrderId = `hvo_${randomUUID()}`;
      await trx("hall_vendor_order").insert({
        id: vendorOrderId,
        master_id: id,
        venue_id: a.venue_id,
        vendor_id: v.id,
        vendor_name: v.name,
        vendor_name_ar: v.name_ar,
        lines: JSON.stringify(q.lines),
        total_fils: v.total_fils,
        prep_minutes: v.prep_minutes,
      });
      await trx("hall_outbox").insert({
        id: `hob_${randomUUID()}`,
        venue_id: a.venue_id,
        aggregate_id: vendorOrderId,
        kind: "vendor_order.created",
        available_at: new Date(),
      });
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
        vendor_order_id: vendorOrderId,
        attempt_id: a.id,
        actor_id: "guest",
        event: "cashier.order_placed",
        after_state: "PLACED",
        reason: "Order sent to kitchen; payment remains due at cashier",
      });
      return {
        id: a.id,
        provider: "cashier",
        status: "pending",
        order_id: id,
        number,
        amount_fils: a.amount_fils,
        checkout_url: null,
      };
    });
    await routeKitchenOutbox(container).run({
      throwOnError: true,
      input: { limit: 100 },
    });
    return new StepResponse(result);
  },
);
export const placeCashierOrder = createWorkflow(
  { name: "hall-place-cashier-order", store: false },
  function (input: { attempt_id: string }) {
    return new WorkflowResponse(step(input));
  },
);
