import {
  createStep,
  StepResponse,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { MedusaError } from "@medusajs/framework/utils";
import type { MedusaContainer } from "@medusajs/framework/types";
import { accessDb } from "../lib/staff-session";
import { payloadHash } from "../lib/canonical-json";
import { reauthenticatePaymentAdmin } from "../lib/payments/reauthenticate";
import {
  billingCommandSchema,
  adminActions,
  type BillingActor,
  type BillingCommand,
} from "../lib/billing/schema";
import { billingPermission, billingAccount } from "../lib/billing/access";
import { billingConflict, billingInvalid } from "../lib/billing/stripe";
import { executeBillingAction } from "../lib/billing/actions";
import { subscriptionQuote, checkQuote } from "../lib/billing/quote";

// Keep connections available for work performed while advisory locks are held.
let activeBillingLocks = 0;
export async function withBillingLock<T>(
  container: MedusaContainer,
  resource: string,
  work: () => Promise<T>,
): Promise<T> {
  if (activeBillingLocks >= 4)
    throw billingConflict("BILLING_OPERATION_PENDING");
  activeBillingLocks++;
  const db = accessDb(container);
  let connection: any;
  try {
    connection = await db.client.acquireConnection();
    await db
      .raw("select pg_advisory_lock(hashtextextended(?,0))", [
        `billing:${resource}`,
      ])
      .connection(connection);
    return await work();
  } finally {
    try {
      if (connection)
        await db
          .raw("select pg_advisory_unlock(hashtextextended(?,0))", [
            `billing:${resource}`,
          ])
          .connection(connection);
    } finally {
      if (connection) await db.client.releaseConnection(connection);
      activeBillingLocks--;
    }
  }
}
async function authorize(
  container: MedusaContainer,
  actor: BillingActor,
  data: Omit<BillingCommand, "password">,
) {
  if (adminActions.has(data.command.action))
    return billingPermission(container, actor);
  if (data.command.action === "self_enroll") {
    const vendor = await accessDb(container)("hall_vendor")
      .where({ id: data.command.vendor_id, active: true })
      .whereNull("deleted_at")
      .first();
    if (!vendor) throw billingInvalid("BILLING_LOCATION_UNAVAILABLE");
    return billingPermission(container, actor, {
      venue_id: vendor.venue_id,
      vendor_id: vendor.id,
    });
  }
  if ("account_id" in data.command)
    return billingAccount(container, actor, data.command.account_id, data.mode);
  throw billingInvalid("BILLING_COMMAND_INVALID");
}
function safeFailure(error: any) {
  if (
    error instanceof MedusaError &&
    /^(BILLING_|STAFF_|SUBSCRIPTION_)/.test(error.message)
  )
    return { code: error.message, definitive: true };
  if (error?.type === "StripeCardError")
    return { code: "BILLING_PAYMENT_ACTION_REQUIRED", definitive: true };
  if ([400, 401, 403, 404].includes(error?.statusCode))
    return { code: "BILLING_PROVIDER_REQUEST_REJECTED", definitive: true };
  if (
    typeof error?.message === "string" &&
    /^(PAYMENT_SECRET_STORAGE_UNAVAILABLE|PAYMENT_CREDENTIAL_MISSING)$/.test(
      error.message,
    )
  )
    return { code: "BILLING_CREDENTIALS_REQUIRED", definitive: true };
  return { code: "BILLING_OPERATION_PENDING", definitive: false };
}

/** Replays only previously authorized, non-secret payloads. Never logs provider errors. */
export async function runBillingCommand(
  container: MedusaContainer,
  id: string,
) {
  const db = accessDb(container),
    initial = await db("hall_billing_command").where({ id }).first();
  if (!initial) throw billingInvalid("BILLING_COMMAND_NOT_FOUND");
  return withBillingLock(
    container,
    `${initial.mode}:${initial.resource}`,
    async () => {
      const row = await db("hall_billing_command").where({ id }).first();
      if (row.status === "done") {
        // Retrying a completed command must not bypass current offer eligibility.
        const c = row.payload.command;
        if (c.action === "checkout") {
          const a = await billingAccount(
            container,
            {
              actorType: row.actor_type,
              actorId: row.actor_id,
              mfaVerified: true,
            },
            c.account_id,
            row.mode,
          );
          const price = await db("hall_billing_price")
            .where({ id: c.price_id, mode: row.mode, current: true })
            .first();
          if (!price) throw billingInvalid("BILLING_PRICE_UNAVAILABLE");
          const { quote } = await subscriptionQuote(
            container,
            {
              plan_code: price.plan_code,
              interval: price.interval,
              promotion_code: c.promotion_code,
            },
            row.mode,
            a.stripe_customer_id,
          );
          checkQuote(c.quote_id, quote.id);
        }
        return row.result;
      }
      if (row.status !== "pending")
        throw billingConflict(row.error_code || "BILLING_REVIEW_REQUIRED");
      if (Date.now() - new Date(row.created_at).getTime() > 23 * 3600000) {
        await db("hall_billing_command").where({ id }).update({
          status: "review",
          error_code: "BILLING_REVIEW_REQUIRED",
          updated_at: new Date(),
        });
        throw billingConflict("BILLING_REVIEW_REQUIRED");
      }
      try {
        await authorize(
          container,
          {
            actorType: row.actor_type,
            actorId: row.actor_id,
            mfaVerified: true,
          },
          row.payload,
        );
        let result: unknown;
        if (
          ["plan", "enroll", "self_enroll", "resolve_review"].includes(
            row.payload.command.action,
          )
        ) {
          result = await db.transaction(async (trx) => {
            const value = await executeBillingAction(
              container,
              trx,
              row.payload,
            );
            await trx("hall_billing_command")
              .where({ id })
              .update({
                status: "done",
                result: JSON.stringify(value),
                error_code: null,
                updated_at: new Date(),
              });
            return value;
          });
        } else {
          // External operations are not rolled back: persist mappings as soon as Stripe returns.
          result = await executeBillingAction(container, db, row.payload);
          await db("hall_billing_command")
            .where({ id })
            .update({
              status: "done",
              result: JSON.stringify(result),
              error_code: null,
              updated_at: new Date(),
            });
        }
        return result;
      } catch (error) {
        const failure = safeFailure(error);
        await db("hall_billing_command")
          .where({ id })
          .update({
            status: failure.definitive ? "failed" : "pending",
            error_code: failure.code,
            attempts: db.raw("attempts + 1"),
            next_attempt_at: new Date(
              Date.now() +
                Math.min(3600, 30 * 2 ** Math.min(row.attempts, 7)) * 1000,
            ),
            updated_at: new Date(),
          });
        throw billingConflict(failure.code);
      }
    },
  );
}
const step = createStep(
  "hall-billing-command",
  async (
    input: { actor: BillingActor; data: BillingCommand },
    { container },
  ) => {
    const parsed = billingCommandSchema.safeParse(input.data);
    if (!parsed.success) throw billingInvalid("BILLING_COMMAND_INVALID");
    const d = parsed.data,
      db = accessDb(container);
    await authorize(container, input.actor, d);
    if (adminActions.has(d.command.action)) {
      if (!d.password || !input.actor.identityId)
        throw billingInvalid("BILLING_PASSWORD_REQUIRED");
      const window = Math.floor(Date.now() / 900000);
      const limit = await db.raw(
        "insert into hall_auth_limit(id,attempts,expires_at) values (?,1,?) on conflict(id) do update set attempts=hall_auth_limit.attempts+1 returning attempts",
        [
          payloadHash({
            purpose: "billing-reauth",
            identity: input.actor.identityId,
            window,
          }),
          new Date((window + 1) * 900000),
        ],
      );
      if (limit.rows[0].attempts > 20)
        throw billingConflict("BILLING_RATE_LIMITED");
      await reauthenticatePaymentAdmin(
        container,
        input.actor.identityId,
        d.password,
      );
    }
    const { password: _, ...payload } = d;
    const hash = payloadHash({
      actor: `${input.actor.actorType}:${input.actor.actorId}`,
      payload,
    });
    const resource =
      "account_id" in d.command
        ? d.command.account_id
        : d.command.action === "enroll"
          ? `vendor:${d.command.vendor_id}`
          : d.command.action === "self_enroll"
            ? `vendor:${d.command.vendor_id}`
            : d.command.action === "resolve_review"
              ? `review:${d.command.command_id}`
              : "catalog";
    await db.transaction(async (trx) => {
      await trx.raw("select pg_advisory_xact_lock(hashtextextended(?,0))", [
        `billing-reserve:${d.mode}:${resource}`,
      ]);
      const prior = await trx("hall_billing_command")
        .where({ id: d.key })
        .first();
      if (prior) {
        if (prior.request_hash !== hash)
          throw billingConflict("BILLING_RETRY_CHANGED");
        return;
      }
      if (
        await trx("hall_billing_command")
          .where({ mode: d.mode, resource })
          .whereIn("status", ["pending", "review"])
          .first()
      )
        throw billingConflict("BILLING_OPERATION_PENDING");
      await trx("hall_billing_command").insert({
        id: d.key,
        mode: d.mode,
        resource,
        actor_type: input.actor.actorType,
        actor_id: input.actor.actorId,
        request_hash: hash,
        payload: JSON.stringify(payload),
      });
    });
    return new StepResponse(await runBillingCommand(container, d.key));
  },
);
export const manageBilling = createWorkflow(
  { name: "hall-manage-billing", store: false },
  function (input: { actor: BillingActor; data: BillingCommand }) {
    return new WorkflowResponse(step(input));
  },
);
