import {
  createStep,
  StepResponse,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { accessDb } from "../lib/staff-session";
import { captureLedger, refundLedger } from "./ledger-posting";
const step = createStep(
  "hall-backfill-ledger",
  async (input: { limit?: number }, { container }) => {
    const db = accessDb(container),
      orders = await db("hall_master_order as o")
        .where("o.payment_status", "paid")
        .whereNotExists(
          db("hall_ledger_journal as j")
            .select("j.id")
            .whereRaw("j.master_id=o.id and j.kind='capture'"),
        )
        .orderBy("o.paid_at")
        .limit(Math.min(input.limit || 100, 1000));
    for (const row of orders)
      await db.transaction(async (trx) => {
        const order = await trx("hall_master_order")
            .where({ id: row.id })
            .forUpdate()
            .first(),
          attempt = await trx("hall_payment_attempt")
            .where({ id: order.attempt_id })
            .first();
        await captureLedger(trx, order, attempt);
        const refunds = await trx("hall_refund")
          .where({ master_id: order.id, status: "succeeded" })
          .orderBy("verified_at")
          .orderBy("id");
        for (const r of refunds) await refundLedger(trx, r, order);
      });
    return new StepResponse({ posted: orders.length });
  },
);
export const backfillLedger = createWorkflow(
  { name: "hall-backfill-ledger", store: false },
  function (input: { limit?: number }) {
    return new WorkflowResponse(step(input));
  },
);
