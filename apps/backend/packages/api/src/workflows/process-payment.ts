import { placeCashierOrder } from "./cashier-order";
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
import { confirmPayment } from "./confirm-payment";
import { routeKitchenOutbox } from "./route-kitchen";
const step = createStep(
  "hall-process-payment",
  async (input: { attempt_id: string }, { container }) => {
    const db = accessDb(container);
    const initial = await db("hall_payment_attempt").where({id:input.attempt_id}).first();
    if (initial?.provider === "cashier") {
      const {result} = await placeCashierOrder(container).run({throwOnError:true,input});
      return new StepResponse(result);
    }
    await db.transaction(async (trx) => {
      await trx.raw("select pg_advisory_xact_lock(hashtextextended(?,0))", [
        `payment-submit:${input.attempt_id}`,
      ]);
      const a = await trx("hall_payment_attempt")
        .where({ id: input.attempt_id })
        .first();
      if (!a) throw new Error("PAYMENT_NOT_FOUND");
      if (a.external_id || a.status !== "created") return;
      try {
        const evidence = await (
          await attemptAdapter(container, a)
        ).createPaymentIntent(a);
        await trx("hall_payment_attempt")
          .where({ id: a.id })
          .update({
            external_id: evidence.external_id,
            checkout_url: evidence.checkout_url,
            status: "pending",
            last_checked_at: new Date(),
            updated_at: new Date(),
          });
      } catch (error) {
        const code =
          error instanceof PaymentProviderError
            ? error.code
            : "PROVIDER_UNAVAILABLE";
        await trx("hall_payment_attempt")
          .where({ id: a.id })
          .update({
            last_checked_at: new Date(),
            updated_at: new Date(),
            ...(code === "PROVIDER_IDEMPOTENCY_WINDOW_EXPIRED"
              ? { status: "review" }
              : {}),
          });
        await trx("hall_payment_audit").insert({
          id: `hpaudit_${randomUUID()}`,
          venue_id: a.venue_id,
          configuration_id: a.configuration_id,
          attempt_id: a.id,
          actor_key: "system",
          event: "payment.submission_uncertain",
          reason: code,
        });
      }
    });
    let attempt = await db("hall_payment_attempt")
      .where({ id: input.attempt_id })
      .first();
    if (
      attempt.external_id &&
      attempt.status === "pending"
    ) {
      try {
        await confirmPayment(container).run({
          throwOnError: true,
          input: { attempt_id: attempt.id },
        });
      } catch {
        await db("hall_payment_attempt")
          .where({ id: attempt.id })
          .update({ last_checked_at: new Date(), updated_at: new Date() });
      }
    }
    const order = await db("hall_master_order")
      .where({ attempt_id: attempt.id })
      .first();
    if (order)
      await routeKitchenOutbox(container).run({
        throwOnError: true,
        input: { limit: 100 },
      });
    attempt = await db("hall_payment_attempt")
      .where({ id: attempt.id })
      .first();
    return new StepResponse({
      id: attempt.id,
      status: attempt.status,
      provider: attempt.provider,
      amount_fils: attempt.amount_fils,
      checkout_url: attempt.checkout_url,
      order_id: order?.id || null,
      number: order?.number || null,
    });
  },
);
export const processPayment = createWorkflow(
  { name: "hall-process-payment", store: false },
  function (input: { attempt_id: string }) {
    return new WorkflowResponse(step(input));
  },
);
