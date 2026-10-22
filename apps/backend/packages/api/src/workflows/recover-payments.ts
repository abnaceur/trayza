import {
  createStep,
  StepResponse,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { accessDb } from "../lib/staff-session";
import { confirmPayment } from "./confirm-payment";
import { processRefund } from "./process-refund";
import { processPayment } from "./process-payment";
const step = createStep(
  "hall-recover-payments",
  async (_input: { limit?: number }, { container }) => {
    const db = accessDb(container),
      attempts = await db("hall_payment_attempt")
        .whereIn("status", ["created", "pending"])
        .where(b => b.whereNot("provider", "cashier").orWhereNotExists(db("hall_master_order as m").select("m.id").whereRaw("m.attempt_id = hall_payment_attempt.id")))
        .where((b) =>
          b
            .whereNull("last_checked_at")
            .orWhere("last_checked_at", "<", new Date(Date.now() - 60000)),
        )
        .orderByRaw("last_checked_at asc nulls first")
        .limit(20);
    let checked = 0;
    for (const a of attempts)
      try {
        await processPayment(container).run({
          throwOnError: true,
          input: { attempt_id: a.id },
        });
        checked++;
      } catch {
        /* attempt remains recoverable */
      }
    const refunds = await db("hall_refund")
      .whereIn("status", ["requested", "submitting", "pending"])
      .where((b) =>
        b
          .whereNull("last_checked_at")
          .orWhere("last_checked_at", "<", new Date(Date.now() - 60000)),
      )
      .orderByRaw("last_checked_at asc nulls first")
      .limit(20);
    for (const r of refunds)
      try {
        await processRefund(container).run({
          throwOnError: true,
          input: { refund_id: r.id },
        });
      } catch {}
    const events = await db("hall_payment_webhook")
      .where({ status: "pending" })
      .where("available_at", "<=", new Date())
      .orderBy("available_at")
      .limit(30);
    for (const e of events) {
      if (e.object_type === "refund") {
        try {
          const r = await db("hall_refund")
            .where({
              configuration_id: e.configuration_id,
              external_id: e.external_id,
            })
            .first();
          if (!r) throw new Error();
          const { result } = await processRefund(container).run({
            throwOnError: true,
            input: { refund_id: r.id },
          });
          if (!["succeeded", "failed"].includes(result.status) || (e.safe_payload.status === "REFUNDED" && result.status !== "succeeded"))
            throw new Error();
          await db("hall_payment_webhook")
            .where({ id: e.id, status: "pending" })
            .update({
              status: "processed",
              processed_at: new Date(),
              updated_at: new Date(),
            });
        } catch {
          await db("hall_payment_webhook")
            .where({ id: e.id, status: "pending" })
            .update({
              attempts: e.attempts + 1,
              status: e.attempts >= 7 ? "failed" : "pending",
              available_at: new Date(Date.now() + 60000),
              error_code: "REFUND_VERIFICATION_PENDING",
              updated_at: new Date(),
            });
        }
        continue;
      }
      try {
        const a = await db("hall_payment_attempt")
          .where({
            configuration_id: e.configuration_id,
            external_id: e.external_id,
          })
          .first();
        if (!a) throw new Error("UNMATCHED_PAYMENT");
        await confirmPayment(container).run({throwOnError:true,input:{attempt_id:a.id}});
        await processPayment(container).run({
          throwOnError: true,
          input: { attempt_id: a.id },
        });
        const fresh = await db("hall_payment_attempt")
          .where({ id: a.id })
          .first();
        if (["created", "pending", "review"].includes(fresh.status) || (e.safe_payload.status === "CAPTURED" && fresh.status !== "captured"))
          throw new Error("PAYMENT_NOT_VERIFIED");
        await db.transaction(async (trx) => {
          await trx("hall_payment_webhook")
            .where({ id: e.id, status: "pending" })
            .update({
              status: "processed",
              processed_at: new Date(),
              updated_at: new Date(),
            });
          const c = await trx("hall_payment_configuration")
            .where({ id: e.configuration_id })
            .forUpdate()
            .first();
          await trx("hall_payment_configuration")
            .where({ id: c.id })
            .update({
              checks: JSON.stringify({
                ...c.checks,
                webhook_verified: true,
                ...(c.mode === "test" && fresh.status === "captured"
                  ? { sandbox_capture_verified: true }
                  : {}),
              }),
              updated_at: new Date(),
            });
        });
      } catch {
        await db("hall_payment_webhook")
          .where({ id: e.id, status: "pending" })
          .update({
            attempts: e.attempts + 1,
            status: e.attempts >= 7 ? "failed" : "pending",
            available_at: new Date(
              Date.now() + Math.min(300000, 1000 * 2 ** e.attempts),
            ),
            error_code: "PAYMENT_VERIFICATION_PENDING",
            updated_at: new Date(),
          });
      }
    }
    return new StepResponse({ checked });
  },
);
export const recoverPayments = createWorkflow(
  { name: "hall-recover-payments", store: false },
  function (input: { limit?: number }) {
    return new WorkflowResponse(step(input));
  },
);
