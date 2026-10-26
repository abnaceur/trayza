import { z } from "zod";
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils";
import type { MedusaContainer } from "@medusajs/framework/types";
import {
  approveSellerWorkflow,
  createSellerAccountWorkflow,
} from "@mercurjs/core/workflows";
import { accessDb } from "../staff-session";
import { payloadHash } from "../canonical-json";
import { activeBillingMode } from "./schema";
import { billingConflict, billingInvalid } from "./stripe";
import { withBillingLock } from "../../workflows/billing-command";
import { readStripeBillingSettings } from "../payments/stripe-billing";
import { subscriptionQuote, checkQuote } from "./quote";

export const subscriptionSignupSchema = z
  .object({
    key: z.string().uuid(),
    email: z
      .string()
      .trim()
      .email()
      .max(254)
      .transform((v) => v.toLowerCase()),
    password: z.string().min(12).max(128),
    owner_name: z.string().trim().min(2).max(100),
    restaurant_name: z.string().trim().min(2).max(100),
    restaurant_name_ar: z.string().trim().max(100).default(""),
    plan_code: z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/),
    interval: z.enum(["month", "year"]),
    consent: z.literal(true),
    promotion_code: z.string().trim().max(40).optional(),
    quote_id: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
  })
  .strict();

/** Restartable signup. Passwords are handed only to the native auth provider,
 * never to a stored workflow, command payload, log or audit record. */
export async function registerSubscription(
  container: MedusaContainer,
  input: unknown,
) {
  const parsed = subscriptionSignupSchema.safeParse(input);
  if (!parsed.success) throw billingInvalid("SIGNUP_INVALID_REQUEST");
  const d = parsed.data,
    db = accessDb(container),
    mode = activeBillingMode();
  const settings = await readStripeBillingSettings(container, mode);
  if (
    !settings.storage_ready ||
    !settings.secret_configured ||
    !settings.webhook_configured
  )
    throw billingConflict("BILLING_CHECKOUT_UNAVAILABLE");
  const price = await db("hall_billing_price as p")
    .join("hall_billing_plan as plan", "plan.code", "p.plan_code")
    .where({
      "p.mode": mode,
      "p.plan_code": d.plan_code,
      "p.interval": d.interval,
      "p.current": true,
      "plan.published": true,
    })
    .select("p.id")
    .first();
  if (!price) throw billingInvalid("BILLING_PLAN_UNAVAILABLE");
  if (d.quote_id || d.promotion_code) {
    const { quote } = await subscriptionQuote(
      container,
      {
        plan_code: d.plan_code,
        interval: d.interval,
        promotion_code: d.promotion_code || "",
      },
      mode,
    );
    checkQuote(d.quote_id, quote.id);
  }
  // Offer eligibility is checked on every attempt; it is not an identity detail.
  const {
    password: _,
    quote_id: _quote,
    promotion_code: _promotion,
    ...details
  } = d;
  const hash = payloadHash(details);
  return withBillingLock(container, `signup:${d.email}`, async () => {
    let row = await db("hall_subscription_signup")
      .where({ email: d.email })
      .first();
    if (
      row &&
      (row.id !== d.key || row.request_hash !== hash || row.mode !== mode)
    )
      throw billingConflict("SIGNUP_ACCOUNT_EXISTS");
    const auth = container.resolve(Modules.AUTH);
    const [provider] = await auth.listProviderIdentities({
      provider: "emailpass",
      entity_id: d.email,
    });
    if (!row && provider) throw billingConflict("SIGNUP_ACCOUNT_EXISTS");
    if (!row) {
      row = {
        id: d.key,
        email: d.email,
        request_hash: hash,
        mode,
        venue_id: `hall_${d.key}`,
        vendor_id: `hv_${d.key}`,
        status: "pending",
      };
      await db("hall_subscription_signup").insert(row);
    }
    const result = provider
      ? await auth.authenticate("emailpass", {
          body: { email: d.email, password: d.password },
        })
      : await auth.register("emailpass", {
          body: { email: d.email, password: d.password },
        });
    if (!result.success || !result.authIdentity)
      throw billingConflict("SIGNUP_ACCOUNT_EXISTS");
    const identity = result.authIdentity;
    if (
      (row.identity_id && row.identity_id !== identity.id) ||
      identity.app_metadata?.user_id ||
      (identity.app_metadata?.member_id &&
        identity.app_metadata?.trayza_signup !== d.key)
    )
      throw billingConflict("SIGNUP_ACCOUNT_EXISTS");
    await auth.updateAuthIdentities({
      id: identity.id,
      app_metadata: { ...identity.app_metadata, trayza_signup: d.key },
    });
    await db("hall_subscription_signup")
      .where({ id: d.key })
      .update({ identity_id: identity.id });
    const query = container.resolve(ContainerRegistrationKeys.QUERY);
    const { data: sellers } = await query.graph({
      entity: "seller",
      fields: ["id", "status", "metadata"],
      filters: { email: d.email },
    });
    let seller:
      | {
          id: string;
          status: string;
          metadata?: Record<string, unknown> | null;
        }
      | undefined = sellers[0];
    if (seller && seller.metadata?.trayza_signup !== d.key)
      throw billingConflict("SIGNUP_ACCOUNT_EXISTS");
    if (!seller) {
      const { result: created } = await createSellerAccountWorkflow(
        container,
      ).run({
        throwOnError: true,
        input: {
          auth_identity_id: identity.id,
          member_email: d.email,
          first_name: d.owner_name,
          last_name: "",
          seller: {
            name: d.restaurant_name,
            email: d.email,
            currency_code: "aed",
            metadata: { trayza_signup: d.key },
          },
        },
      });
      seller = created;
    }
    // A registered owner can prepare their own restaurant. Paid entitlements and
    // the existing menu/payment activation gates control public availability.
    if (seller.status === "pending_approval")
      await approveSellerWorkflow(container).run({
        throwOnError: true,
        input: { seller_id: seller.id },
      });
    const refreshed = await auth.retrieveAuthIdentity(identity.id);
    const memberId = refreshed.app_metadata?.member_id as string | undefined;
    if (!memberId) throw billingConflict("SIGNUP_RETRY_REQUIRED");
    await db.transaction(async (trx) => {
      await trx("hall_venue")
        .insert({ id: row.venue_id, name: d.restaurant_name })
        .onConflict("id")
        .ignore();
      await trx("hall_venue_profile")
        .insert({
          id: `hvp_${d.key}`,
          venue_id: row.venue_id,
          name_ar: d.restaurant_name_ar || d.restaurant_name,
          support_email: d.email,
          ordering_open: false,
          closure_message: "Restaurant setup in progress",
        })
        .onConflict("id")
        .ignore();
      await trx("hall_vendor")
        .insert({
          id: row.vendor_id,
          venue_id: row.venue_id,
          seller_id: seller.id,
        })
        .onConflict("id")
        .ignore();
      await trx("hall_vendor_menu")
        .insert({
          id: `hvm_${d.key}`,
          vendor_id: row.vendor_id,
          venue_id: row.venue_id,
          name: d.restaurant_name,
          name_ar: d.restaurant_name_ar || d.restaurant_name,
          closed: true,
        })
        .onConflict("id")
        .ignore();
      for (const role of ["vendor_admin", "venue_admin"]) {
        await trx("hall_assignment")
          .insert({
            id: `has_${d.key}_${role}`,
            actor_type: "member",
            actor_id: memberId,
            role,
            venue_id: row.venue_id,
            vendor_id: role === "vendor_admin" ? row.vendor_id : null,
            created_by: "subscription-signup",
          })
          .onConflict("id")
          .ignore();
      }
      // Reserve both environments: test signup never grants unrestricted live access.
      for (const environment of ["sandbox", "live"]) {
        await trx("hall_billing_account")
          .insert({
            id: `hba_${d.key}_${environment}`,
            vendor_id: row.vendor_id,
            venue_id: row.venue_id,
            mode: environment,
            email: d.email,
          })
          .onConflict(["vendor_id", "mode"])
          .ignore();
      }
      if (row.status !== "ready")
        await trx("hall_access_audit")
          .insert({
            id: `haa_signup_${d.key}`,
            actor_id: memberId,
            action: "subscription.signup",
            target_id: row.vendor_id,
            venue_id: row.venue_id,
            vendor_id: row.vendor_id,
            reason: "Restaurant owner self-service signup",
            detail: JSON.stringify({
              mode,
              plan: d.plan_code,
              interval: d.interval,
            }),
          })
          .onConflict("id")
          .ignore();
      await trx("hall_subscription_signup").where({ id: d.key }).update({
        seller_id: seller.id,
        member_id: memberId,
        status: "ready",
        updated_at: new Date(),
      });
    });
    return {
      actor_type: "member",
      account_id: `hba_${d.key}_${mode}`,
      mode,
      price_id: price.id,
    };
  });
}
