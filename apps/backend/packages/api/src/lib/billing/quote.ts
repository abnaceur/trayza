import { z } from "zod";
import type { MedusaContainer } from "@medusajs/framework/types";
import { accessDb } from "../staff-session";
import { payloadHash } from "../canonical-json";
import {
  billingStripe,
  billingInvalid,
  billingConflict,
  stripeId,
} from "./stripe";
import { activeBillingMode, type BillingMode } from "./schema";

export const quoteSelectionSchema = z
  .object({
    plan_code: z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/),
    interval: z.enum(["month", "year"]),
    promotion_code: z.string().trim().max(40).default(""),
  })
  .strict();

/** All monetary values are minor units. Clients supply selections, never prices.
 * An explicit code fails closed; an empty code selects the best published offer.
 * Stripe previews are read-only and do not reserve a redemption or charge money.
 */
export async function subscriptionQuote(
  container: MedusaContainer,
  input: unknown,
  mode: BillingMode = activeBillingMode(),
  customerId?: string | null,
) {
  const parsed = quoteSelectionSchema.safeParse(input);
  if (!parsed.success) throw billingInvalid("BILLING_QUOTE_INVALID");
  const selection = parsed.data,
    db = accessDb(container);
  const price = await db("hall_billing_price as p")
    .join("hall_billing_plan as plan", "plan.code", "p.plan_code")
    .where({
      "p.mode": mode,
      "p.plan_code": selection.plan_code,
      "p.interval": selection.interval,
      "p.current": true,
      "plan.published": true,
    })
    .select("p.*")
    .first();
  if (!price) throw billingInvalid("BILLING_PRICE_UNAVAILABLE");
  const code = selection.promotion_code.toUpperCase();
  const offers = await db("hall_billing_offer")
    .where({ mode, active: true })
    .where("starts_at", "<=", new Date())
    .where("ends_at", ">", new Date())
    .modify((q) => (code ? q.where({ code }) : q.where({ published: true })))
    .orderBy("created_at", "desc")
    .limit(100);
  let promotion: any = null,
    discount = 0;
  const candidates = offers.filter((o) =>
    o.plan_codes.includes(price.plan_code),
  );
  if (code && !candidates.length)
    throw billingInvalid("BILLING_COUPON_UNAVAILABLE");
  if (candidates.length) {
    const stripe = await billingStripe(container, mode);
    for (const offer of candidates) {
      try {
        const remote = await stripe.promotionCodes.retrieve(
          offer.stripe_promotion_id,
        );
        const coupon = await stripe.coupons.retrieve(offer.stripe_coupon_id, {
          expand: ["applies_to"],
        });
        const now = Math.floor(Date.now() / 1000);
        const product = `prod_trayza_${mode}_${price.plan_code}`;
        if (
          !remote.active ||
          !coupon.valid ||
          remote.livemode !== (mode === "live") ||
          coupon.livemode !== (mode === "live") ||
          remote.code.toUpperCase() !== offer.code ||
          stripeId(remote.promotion.coupon) !== coupon.id ||
          (remote.expires_at && remote.expires_at <= now) ||
          (coupon.redeem_by && coupon.redeem_by <= now) ||
          (remote.max_redemptions &&
            remote.times_redeemed >= remote.max_redemptions) ||
          (coupon.max_redemptions &&
            coupon.times_redeemed >= coupon.max_redemptions) ||
          remote.times_redeemed >= offer.max_redemptions ||
          (remote.customer && stripeId(remote.customer) !== customerId) ||
          remote.customer_account ||
          !coupon.applies_to?.products?.includes(product) ||
          coupon.duration !== offer.duration ||
          coupon.duration_in_months !== offer.months ||
          remote.restrictions.first_time_transaction !== offer.first_purchase ||
          (offer.kind === "percent"
            ? coupon.percent_off !== offer.value
            : coupon.amount_off !== offer.value || coupon.currency !== "aed") ||
          (remote.restrictions.minimum_amount &&
            (remote.restrictions.minimum_amount_currency !== "aed" ||
              price.amount < remote.restrictions.minimum_amount))
        )
          throw billingInvalid("BILLING_COUPON_UNAVAILABLE");
        if (customerId && offer.first_purchase) {
          const [subscriptions, payments, invoices] = await Promise.all([
            stripe.subscriptions.list({
              customer: customerId,
              status: "all",
              limit: 1,
            }),
            stripe.paymentIntents.list({ customer: customerId, limit: 1 }),
            stripe.invoices.list({
              customer: customerId,
              status: "paid",
              limit: 1,
            }),
          ]);
          if (
            subscriptions.data.length ||
            payments.data.length ||
            invoices.data.length
          )
            throw billingInvalid("BILLING_COUPON_UNAVAILABLE");
        }
        const preview = await stripe.invoices.createPreview({
          currency: "aed",
          ...(customerId ? { customer: customerId } : {}),
          automatic_tax: { enabled: false },
          discounts: [{ promotion_code: remote.id }],
          subscription_details: {
            items: [
              {
                quantity: 1,
                price_data: {
                  currency: "aed",
                  product,
                  unit_amount: price.amount,
                  recurring: { interval: price.interval },
                  tax_behavior: "exclusive",
                },
              },
            ],
          },
        });
        const amount = (preview.total_discount_amounts || []).reduce(
          (sum, d) => sum + d.amount,
          0,
        );
        if (
          preview.currency !== "aed" ||
          preview.livemode !== (mode === "live") ||
          preview.subtotal !== price.amount ||
          !Number.isSafeInteger(amount) ||
          amount <= 0 ||
          amount > price.amount
        )
          throw billingConflict("BILLING_QUOTE_UNAVAILABLE");
        if (amount > discount) {
          promotion = offer;
          discount = amount;
        }
      } catch (error) {
        // A provider outage must never silently replace an advertised discount with full price.
        if (
          (error as any)?.message === "BILLING_COUPON_UNAVAILABLE" ||
          (error as any)?.type === "StripeInvalidRequestError"
        ) {
          if (code) throw billingInvalid("BILLING_COUPON_UNAVAILABLE");
          if ((error as any)?.type === "StripeInvalidRequestError")
            throw billingConflict("BILLING_QUOTE_UNAVAILABLE");
          continue;
        }
        throw billingConflict("BILLING_QUOTE_UNAVAILABLE");
      }
    }
  }
  const offer = promotion
    ? {
        code: promotion.code,
        kind: promotion.kind,
        value: promotion.value,
        duration: promotion.duration,
        months: promotion.months,
        first_purchase: promotion.first_purchase,
        ends_at: new Date(promotion.ends_at).toISOString(),
      }
    : null;
  const values = {
    mode,
    price_id: price.id,
    plan_code: price.plan_code,
    interval: price.interval,
    currency: "aed",
    amount: price.amount,
    discount,
    total: price.amount - discount,
    offer,
  };
  return { quote: { ...values, id: payloadHash(values) }, price, promotion };
}

export function checkQuote(expected: string | undefined, actual: string) {
  if (expected && expected !== actual)
    throw billingConflict("BILLING_QUOTE_CHANGED");
}
