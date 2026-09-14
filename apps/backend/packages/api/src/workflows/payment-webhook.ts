import { randomUUID } from "node:crypto";
import {
  createStep,
  StepResponse,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { MedusaError } from "@medusajs/framework/utils";
import { accessDb } from "../lib/staff-session";
import { configuredAdapter } from "../lib/payments/registry";
const step = createStep(
  "hall-receive-payment-webhook",
  async (
    input: {
      configuration_id: string;
      raw: string;
      headers: Record<string, unknown>;
    },
    { container },
  ) => {
    const db = accessDb(container),
      c = await db("hall_payment_configuration")
        .where({ id: input.configuration_id })
        .first();
    if (!c || c.provider !== "tap")
      throw new MedusaError(MedusaError.Types.NOT_FOUND, "WEBHOOK_UNAVAILABLE");
    let event;
    try {
      event = await configuredAdapter(container, c).parseAndVerifyWebhook(
        Buffer.from(input.raw, "utf8"),
        input.headers,
      );
    } catch {
      throw new MedusaError(
        MedusaError.Types.UNAUTHORIZED,
        "WEBHOOK_SIGNATURE_INVALID",
      );
    }
    await db.transaction(async (trx) => {
      await trx("hall_payment_webhook")
        .insert({
          id: `hpw_${randomUUID()}`,
          venue_id: c.venue_id,
          configuration_id: c.id,
          event_key: event.event_key,
          external_id: event.external_id,
          object_type: event.object_type,
          available_at: new Date(),
          safe_payload: JSON.stringify(event.safe_payload),
        })
        .onConflict(["configuration_id", "event_key"])
        .ignore();
    });
    return new StepResponse({ received: true });
  },
);
export const receivePaymentWebhook = createWorkflow(
  { name: "hall-receive-payment-webhook", store: false },
  function (input: {
    configuration_id: string;
    raw: string;
    headers: Record<string, unknown>;
  }) {
    return new WorkflowResponse(step(input));
  },
);
