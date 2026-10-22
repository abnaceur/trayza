import Stripe from "stripe";
import {
  createStep,
  StepResponse,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import type { MedusaContainer } from "@medusajs/framework/types";
import { createHash } from "node:crypto";
import { accessDb } from "../lib/staff-session";
import { resolveStripeBillingSecret } from "../lib/payments/stripe-billing";
import { billingStripe, billingInvalid, stripeId } from "../lib/billing/stripe";
import { syncBillingAccount } from "../lib/billing/sync";
import type { BillingMode } from "../lib/billing/schema";
import { withBillingLock, runBillingCommand } from "./billing-command";

const receive = createStep(
  "hall-billing-receive-event",
  async (
    input: { mode: BillingMode; raw: string; signature: string },
    { container },
  ) => {
    const secret = await resolveStripeBillingSecret(
      container,
      "webhook",
      input.mode,
    );
    let event: Stripe.Event;
    try {
      event = Stripe.webhooks.constructEvent(
        input.raw,
        input.signature,
        secret,
        300,
      );
    } catch {
      throw billingInvalid("BILLING_SIGNATURE_INVALID");
    }
    if (event.livemode !== (input.mode === "live"))
      throw billingInvalid("BILLING_MODE_MISMATCH");
    const object = event.data.object as any;
    const relevant =
      event.type.startsWith("customer.subscription.") ||
      event.type.startsWith("invoice.") ||
      event.type.startsWith("checkout.session.") ||
      event.type.startsWith("subscription_schedule.");
    const customerId = stripeId(object.customer);
    const subscriptionId =
      object.object === "subscription"
        ? object.id
        : stripeId(
            object.subscription ||
              object.parent?.subscription_details?.subscription,
          );
    const hash = createHash("sha256").update(input.raw).digest("hex");
    const db = accessDb(container);
    await db("hall_billing_event")
      .insert({
        id: event.id,
        mode: input.mode,
        type: event.type,
        payload_hash: hash,
        customer_id: customerId,
        subscription_id: subscriptionId,
        status: relevant ? "pending" : "ignored",
      })
      .onConflict("id")
      .ignore();
    const old = await db("hall_billing_event").where({ id: event.id }).first();
    if (old.mode !== input.mode || old.payload_hash !== hash)
      throw billingInvalid("BILLING_EVENT_COLLISION");
    return new StepResponse({ received: true });
  },
);
export const receiveBillingEvent = createWorkflow(
  { name: "hall-receive-billing-event", store: false },
  function (input: { mode: BillingMode; raw: string; signature: string }) {
    return new WorkflowResponse(receive(input));
  },
);

export async function reconcileBillingAccount(
  container: MedusaContainer,
  id: string,
) {
  const db = accessDb(container),
    account = await db("hall_billing_account").where({ id }).first();
  if (!account?.stripe_customer_id) return;
  await withBillingLock(container, `${account.mode}:${id}`, async () => {
    try {
      await syncBillingAccount(
        db,
        await billingStripe(container, account.mode),
        await db("hall_billing_account").where({ id }).first(),
      );
    } catch {
      await db("hall_billing_account")
        .where({ id })
        .update({
          sync_error: "BILLING_SYNC_FAILED",
          next_sync_at: new Date(Date.now() + 5 * 60000),
        });
      throw new Error("BILLING_SYNC_FAILED");
    }
  });
}
const reconcile = createStep(
  "hall-billing-reconcile",
  async (_: Record<string, never>, { container }) => {
    const db = accessDb(container);
    const commands = await db("hall_billing_command")
      .where({ status: "pending" })
      .where("next_attempt_at", "<=", new Date())
      .orderBy("created_at")
      .limit(20);
    for (const command of commands) {
      try {
        await runBillingCommand(container, command.id);
      } catch {}
    }
    const events = await db("hall_billing_event")
      .where({ status: "pending" })
      .where("next_attempt_at", "<=", new Date())
      .orderBy("created_at")
      .limit(50);
    for (const event of events) {
      const account = await db("hall_billing_account")
        .where({ mode: event.mode })
        .where((q) => {
          q.whereRaw("false");
          if (event.customer_id)
            q.orWhere("stripe_customer_id", event.customer_id);
          if (event.subscription_id)
            q.orWhere("stripe_subscription_id", event.subscription_id);
        })
        .first();
      try {
        if (account) await reconcileBillingAccount(container, account.id);
        // A subscription-created event may precede committing a newly-created customer mapping.
        if (
          !account &&
          Date.now() - new Date(event.created_at).getTime() < 86400000
        )
          throw new Error("WAIT_FOR_MAPPING");
        await db("hall_billing_event")
          .where({ id: event.id })
          .update({
            status: account ? "processed" : "ignored",
            processed_at: new Date(),
            error_code: null,
          });
      } catch {
        await db("hall_billing_event")
          .where({ id: event.id })
          .update({
            attempts: db.raw("attempts+1"),
            error_code: "BILLING_SYNC_PENDING",
            next_attempt_at: new Date(
              Date.now() +
                Math.min(3600, 30 * 2 ** Math.min(event.attempts, 7)) * 1000,
            ),
          });
      }
    }
    const accounts = await db("hall_billing_account")
      .whereNotNull("stripe_customer_id")
      .where("next_sync_at", "<=", new Date())
      .orderBy("next_sync_at")
      .limit(50);
    for (const account of accounts) {
      try {
        await reconcileBillingAccount(container, account.id);
      } catch {}
    }
    return new StepResponse({
      commands: commands.length,
      events: events.length,
      accounts: accounts.length,
    });
  },
);
export const reconcileBilling = createWorkflow(
  { name: "hall-reconcile-billing", store: false },
  function (input: Record<string, never>) {
    return new WorkflowResponse(reconcile(input));
  },
);
