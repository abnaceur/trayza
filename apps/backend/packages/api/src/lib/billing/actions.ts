import type Stripe from "stripe";
import type { Knex } from "knex";
import type { MedusaContainer } from "@medusajs/framework/types";
import {
  billingStripe,
  billingInvalid,
  billingConflict,
  billingReturnUrl,
  safeStripeUrl,
  stripeId,
} from "./stripe";
import { syncBillingAccount } from "./sync";
import type { BillingCommand, BillingMode } from "./schema";
import { subscriptionQuote, checkQuote } from "./quote";

const seconds = (d: string | Date) => Math.floor(new Date(d).getTime() / 1000);
const opts = (key: string, step: string) => ({
  idempotencyKey: `trayza:${key}:${step}`,
});
async function syncPrice(
  db: Knex,
  stripe: Stripe,
  price: any,
  plan: any,
  key: string,
) {
  if (price.stripe_price_id) return price;
  const productId = `prod_trayza_${price.mode}_${plan.code}`;
  try {
    await stripe.products.retrieve(productId);
  } catch (e) {
    if ((e as any).code !== "resource_missing") throw e;
    await stripe.products.create(
      {
        id: productId,
        name: `Trayza ${plan.name}`,
        metadata: { trayza_plan: plan.code },
      },
      opts(key, `product:${plan.code}`),
    );
  }
  const lookup = `trayza_${price.id}`;
  const existing = await stripe.prices.list({
    lookup_keys: [lookup],
    limit: 1,
  });
  const remote =
    existing.data[0] ||
    (await stripe.prices.create(
      {
        currency: "aed",
        unit_amount: price.amount,
        recurring: { interval: price.interval },
        product: productId,
        lookup_key: lookup,
        nickname: `${plan.name} · ${price.interval}`,
        tax_behavior: "exclusive",
        metadata: { trayza_price: price.id, trayza_plan: plan.code },
      },
      opts(key, `price:${price.id}`),
    ));
  if (
    remote.livemode !== (price.mode === "live") ||
    remote.unit_amount !== price.amount ||
    remote.currency !== "aed" ||
    remote.recurring?.interval !== price.interval ||
    (remote.recurring?.interval_count || 1) !== 1 ||
    stripeId(remote.product) !== productId
  )
    throw billingConflict("BILLING_PRICE_MISMATCH");
  await db("hall_billing_price")
    .where({ id: price.id })
    .update({ stripe_price_id: remote.id, stripe_product_id: productId });
  return { ...price, stripe_price_id: remote.id, stripe_product_id: productId };
}
async function selectedPrice(
  db: Knex,
  stripe: Stripe,
  id: string,
  mode: BillingMode,
  key: string,
) {
  const price = await db("hall_billing_price")
    .where({ id, mode, current: true })
    .first();
  const plan =
    price &&
    (await db("hall_billing_plan")
      .where({ code: price.plan_code, published: true })
      .first());
  if (!price || !plan) throw billingInvalid("BILLING_PRICE_UNAVAILABLE");
  return syncPrice(db, stripe, price, plan, key);
}
async function ensureCustomer(
  db: Knex,
  stripe: Stripe,
  account: any,
  key: string,
) {
  if (account.stripe_customer_id) return account;
  const customer = await stripe.customers.create(
    {
      email: account.email,
      metadata: {
        trayza_account: account.id,
        trayza_vendor: account.vendor_id,
      },
    },
    opts(key, `customer:${account.id}`),
  );
  if (customer.livemode !== (account.mode === "live"))
    throw billingConflict("BILLING_MODE_MISMATCH");
  await db("hall_billing_account")
    .where({ id: account.id })
    .update({ stripe_customer_id: customer.id });
  return { ...account, stripe_customer_id: customer.id };
}
async function portal(stripe: Stripe, account: any, key: string, target?: any) {
  const config = await stripe.billingPortal.configurations.create(
    {
      business_profile: { headline: "Manage your Trayza subscription" },
      features: {
        customer_update: {
          enabled: true,
          allowed_updates: ["email", "address", "name", "tax_id"],
        },
        payment_method_update: { enabled: true },
        invoice_history: { enabled: true },
        subscription_cancel: { enabled: true, mode: "at_period_end" },
        subscription_update: target
          ? {
              enabled: true,
              default_allowed_updates: ["price"],
              proration_behavior: "always_invoice",
              products: [
                {
                  product: target.stripe_product_id,
                  prices: [target.stripe_price_id],
                },
              ],
            }
          : { enabled: false },
      },
    },
    opts(key, "portal-config"),
  );
  const sub = target
    ? await stripe.subscriptions.retrieve(account.stripe_subscription_id)
    : null;
  const session = await stripe.billingPortal.sessions.create(
    {
      customer: account.stripe_customer_id,
      configuration: config.id,
      return_url: billingReturnUrl(account.id),
      ...(target && sub
        ? {
            flow_data: {
              type: "subscription_update_confirm" as const,
              subscription_update_confirm: {
                subscription: sub.id,
                items: [
                  {
                    id: sub.items.data[0].id,
                    price: target.stripe_price_id,
                    quantity: 1,
                  },
                ],
              },
              after_completion: {
                type: "redirect" as const,
                redirect: { return_url: billingReturnUrl(account.id) },
              },
            },
          }
        : {}),
    },
    opts(key, "portal-session"),
  );
  const url = safeStripeUrl(session.url, "portal");
  if (!url) throw billingConflict("BILLING_REDIRECT_INVALID");
  return { url };
}

/** Called only from the durable billing-command workflow while holding its resource lock. */
export async function executeBillingAction(
  container: MedusaContainer,
  db: Knex,
  data: Omit<BillingCommand, "password">,
) {
  const c = data.command,
    mode = data.mode,
    key = data.key;
  if (c.action === "resolve_review") {
    const prior = await db("hall_billing_command")
      .where({ id: c.command_id, mode })
      .first();
    if (!prior || prior.status !== "review")
      throw billingConflict("BILLING_REVIEW_NOT_AVAILABLE");
    await db("hall_billing_command")
      .where({ id: prior.id, status: "review" })
      .update({
        status: "failed",
        error_code: "BILLING_REVIEW_RESOLVED",
        updated_at: new Date(),
      });
    return { review_resolved: true };
  }
  if (c.action === "plan") {
    // Catalogue metadata is shared across environments, so lock it globally.
    await db.raw("select pg_advisory_xact_lock(hashtextextended(?,0))", [
      `billing-plan:${c.code}`,
    ]);
    const old = await db("hall_billing_plan").where({ code: c.code }).first();
    if ((old?.version || 0) !== c.expected_version)
      throw billingConflict("BILLING_PLAN_CHANGED");
    if (
      !c.features.includes("menu") ||
      new Set(c.features).size !== c.features.length
    )
      throw billingInvalid("BILLING_INVALID_FEATURES");
    const values = {
      name: c.name,
      name_ar: c.name_ar,
      description: c.description,
      description_ar: c.description_ar,
      features: JSON.stringify(c.features),
      published: c.published,
      version: c.expected_version + 1,
      updated_at: new Date(),
    };
    await db("hall_billing_plan")
      .insert({ code: c.code, ...values })
      .onConflict("code")
      .merge(values);
    for (const [interval, amount] of [
      ["month", c.monthly],
      ["year", c.annual],
    ] as const) {
      const current = await db("hall_billing_price")
        .where({ plan_code: c.code, mode, interval, current: true })
        .first();
      if (
        current &&
        current.amount === amount &&
        JSON.stringify(current.features) === JSON.stringify(c.features)
      )
        continue;
      await db("hall_billing_price")
        .where({ plan_code: c.code, mode, interval, current: true })
        .update({ current: false });
      if (amount !== null)
        await db("hall_billing_price").insert({
          id: `hbp_${key}_${interval}`,
          plan_code: c.code,
          mode,
          interval,
          amount,
          features: JSON.stringify(c.features),
        });
    }
    return { saved: true, plan_code: c.code };
  }
  if (c.action === "enroll" || c.action === "self_enroll") {
    const vendor = await db("hall_vendor")
      .where({ id: c.vendor_id, active: true })
      .whereNull("deleted_at")
      .first();
    if (!vendor) throw billingInvalid("BILLING_LOCATION_UNAVAILABLE");
    const existing = await db("hall_billing_account")
      .where({ vendor_id: c.vendor_id, mode })
      .first();
    if (existing && c.action === "self_enroll")
      return { account_id: existing.id };
    if (existing) throw billingConflict("BILLING_LOCATION_ALREADY_ENROLLED");
    const command =
      c.action === "self_enroll"
        ? await db("hall_billing_command").where({ id: key }).first()
        : null;
    const owner = command
      ? await db(command.actor_type === "member" ? "member" : "user")
          .where({ id: command.actor_id })
          .first("email")
      : null;
    const email = c.action === "enroll" ? c.email : owner?.email;
    if (!email) throw billingInvalid("BILLING_OWNER_REQUIRED");
    const id = `hba_${key}`;
    await db("hall_billing_account").insert({
      id,
      venue_id: vendor.venue_id,
      vendor_id: vendor.id,
      mode,
      email: email.toLowerCase(),
    });
    return { account_id: id };
  }
  const stripe = await billingStripe(container, mode);
  if (c.action === "publish") {
    const plan = await db("hall_billing_plan")
      .where({ code: c.plan_code })
      .first();
    if (!plan) throw billingInvalid("BILLING_PLAN_UNAVAILABLE");
    const prices = await db("hall_billing_price").where({
      plan_code: c.plan_code,
      mode,
      current: true,
    });
    for (const price of prices) await syncPrice(db, stripe, price, plan, key);
    return { published: true };
  }
  if (c.action === "offer") {
    const existing = await db("hall_billing_offer")
      .where({ mode, code: c.code })
      .first();
    if (existing) {
      if (existing.id === `hbo_${key}`) return { offer_id: existing.id };
      throw billingConflict("BILLING_COUPON_CODE_EXISTS");
    }
    if (
      seconds(c.ends_at) <=
        Math.max(seconds(c.starts_at), Math.floor(Date.now() / 1000)) ||
      (c.kind === "percent" && c.value > 100) ||
      (c.duration === "repeating" && !c.months)
    )
      throw billingInvalid("BILLING_INVALID_OFFER");
    const products: string[] = [];
    for (const code of c.plan_codes) {
      const plan = await db("hall_billing_plan").where({ code }).first();
      const price = await db("hall_billing_price")
        .where({ plan_code: code, mode, current: true })
        .first();
      if (!plan || !price) throw billingInvalid("BILLING_PLAN_UNAVAILABLE");
      products.push(
        (await syncPrice(db, stripe, price, plan, key)).stripe_product_id,
      );
    }
    const id = `hbo_${key}`;
    const coupon = await stripe.coupons.create(
      {
        id: `trayza_${key}`,
        name: c.title,
        duration: c.duration,
        ...(c.duration === "repeating"
          ? { duration_in_months: c.months! }
          : {}),
        ...(c.kind === "percent"
          ? { percent_off: c.value }
          : { amount_off: c.value, currency: "aed" }),
        applies_to: { products },
        max_redemptions: c.max_redemptions,
        redeem_by: seconds(c.ends_at),
        metadata: { trayza_offer: id },
      },
      opts(key, "coupon"),
    );
    const promotion = await stripe.promotionCodes.create(
      {
        promotion: { type: "coupon", coupon: coupon.id },
        code: c.code,
        max_redemptions: c.max_redemptions,
        expires_at: seconds(c.ends_at),
        restrictions: { first_time_transaction: c.first_purchase },
        metadata: { trayza_offer: id },
      },
      opts(key, "promotion"),
    );
    const { action: _, ...fields } = c;
    await db("hall_billing_offer").insert({
      id,
      mode,
      ...fields,
      plan_codes: JSON.stringify(c.plan_codes),
      stripe_coupon_id: coupon.id,
      stripe_promotion_id: promotion.id,
    });
    return { offer_id: id };
  }
  if (c.action === "disable_offer") {
    const offer = await db("hall_billing_offer")
      .where({ id: c.offer_id, mode })
      .first();
    if (!offer) throw billingInvalid("BILLING_OFFER_UNAVAILABLE");
    await stripe.promotionCodes.update(
      offer.stripe_promotion_id,
      { active: false },
      opts(key, "disable-promotion"),
    );
    await db("hall_billing_offer")
      .where({ id: offer.id })
      .update({ active: false, published: false });
    return { disabled: true };
  }
  let a = await db("hall_billing_account")
    .where({ id: c.account_id, mode })
    .first();
  a = await ensureCustomer(db, stripe, a, key);
  a = await syncBillingAccount(db, stripe, a);
  if (c.action === "sync") return { synced: true };
  if (c.action === "portal") return portal(stripe, a, key);
  if (c.action === "trial") {
    if (a.stripe_subscription_id) {
      const prior = await stripe.subscriptions.retrieve(
        a.stripe_subscription_id,
      );
      if (prior.metadata.trayza_command === key) return { trial_started: true };
    }
    if (
      a.trial_started_at ||
      (a.stripe_subscription_id &&
        !["canceled", "incomplete_expired"].includes(a.status))
    )
      throw billingConflict("BILLING_TRIAL_ALREADY_USED");
    // An outstanding paid Checkout must not remain redeemable alongside a new trial.
    if (a.checkout_id) {
      const prior = await stripe.checkout.sessions.retrieve(a.checkout_id);
      if (
        prior.status === "complete" &&
        !(
          a.stripe_subscription_id &&
          ["canceled", "incomplete_expired"].includes(a.status) &&
          stripeId(prior.subscription) === a.stripe_subscription_id
        )
      )
        throw billingConflict("BILLING_CHECKOUT_SYNC_PENDING");
      if (prior.status === "open")
        await stripe.checkout.sessions.expire(
          prior.id,
          {},
          opts(key, "expire-checkout"),
        );
    }
    const price = await selectedPrice(db, stripe, c.price_id, mode, key);
    const sub = await stripe.subscriptions.create(
      {
        customer: a.stripe_customer_id,
        items: [{ price: price.stripe_price_id, quantity: 1 }],
        trial_period_days: 14,
        trial_settings: { end_behavior: { missing_payment_method: "pause" } },
        metadata: { trayza_account: a.id, trayza_command: key },
        automatic_tax: {
          enabled: process.env.HALL_BILLING_AUTOMATIC_TAX === "true",
        },
      },
      opts(key, "trial"),
    );
    await db("hall_billing_account").where({ id: a.id }).update({
      stripe_subscription_id: sub.id,
      trial_started_at: new Date(),
      price_id: price.id,
    });
    await syncBillingAccount(db, stripe, {
      ...a,
      stripe_subscription_id: sub.id,
    });
    return { trial_started: true };
  }
  if (c.action === "checkout") {
    if (
      a.stripe_subscription_id &&
      !["canceled", "incomplete_expired"].includes(a.status)
    )
      throw billingConflict("BILLING_SUBSCRIPTION_EXISTS");
    const price = await selectedPrice(db, stripe, c.price_id, mode, key);
    const { quote, promotion } = await subscriptionQuote(
      container,
      {
        plan_code: price.plan_code,
        interval: price.interval,
        promotion_code: c.promotion_code,
      },
      mode,
      a.stripe_customer_id,
    );
    if (quote.price_id !== price.id || quote.amount !== price.amount)
      throw billingConflict("BILLING_QUOTE_CHANGED");
    checkQuote(c.quote_id, quote.id);
    if (a.checkout_id) {
      const prior = await stripe.checkout.sessions.retrieve(a.checkout_id);
      if (
        prior.status === "complete" &&
        !(
          a.stripe_subscription_id &&
          ["canceled", "incomplete_expired"].includes(a.status) &&
          stripeId(prior.subscription) === a.stripe_subscription_id
        )
      )
        throw billingConflict("BILLING_CHECKOUT_SYNC_PENDING");
      if (prior.status === "open") {
        if (
          prior.metadata?.trayza_price === price.id &&
          prior.metadata?.trayza_promotion === (promotion?.id || "") &&
          prior.metadata?.trayza_quote === quote.id
        )
          return { url: safeStripeUrl(prior.url, "checkout") };
        await stripe.checkout.sessions.expire(
          prior.id,
          {},
          opts(key, "expire-checkout"),
        );
      }
    }
    const returnUrl = new URL(billingReturnUrl(a.id));
    returnUrl.pathname = "/subscribe";
    returnUrl.searchParams.set("mode", mode);
    returnUrl.searchParams.set("plan", price.plan_code);
    returnUrl.searchParams.set("interval", price.interval);
    if (promotion) returnUrl.searchParams.set("promotion", promotion.code);
    const session = await stripe.checkout.sessions.create(
      {
        mode: "subscription",
        adaptive_pricing: { enabled: false },
        customer: a.stripe_customer_id,
        line_items: [{ price: price.stripe_price_id, quantity: 1 }],
        ...(promotion
          ? { discounts: [{ promotion_code: promotion.stripe_promotion_id }] }
          : {}),
        subscription_data: { metadata: { trayza_account: a.id } },
        metadata: {
          trayza_account: a.id,
          trayza_price: price.id,
          trayza_promotion: promotion?.id || "",
          trayza_quote: quote.id,
          trayza_command: key,
        },
        client_reference_id: a.id,
        success_url: `${returnUrl.href}&checkout=returned`,
        cancel_url: `${returnUrl.href}&checkout=cancelled`,
        billing_address_collection: "required",
        customer_update: { address: "auto", name: "auto" },
        tax_id_collection: { enabled: true },
        automatic_tax: {
          enabled: process.env.HALL_BILLING_AUTOMATIC_TAX === "true",
        },
      },
      opts(key, "checkout"),
    );
    const url = safeStripeUrl(session.url, "checkout");
    if (
      session.currency !== "aed" ||
      session.livemode !== (mode === "live") ||
      session.amount_subtotal !== quote.amount ||
      session.total_details?.amount_discount !== quote.discount
    ) {
      await stripe.checkout.sessions.expire(
        session.id,
        {},
        opts(key, "expire-mismatched-checkout"),
      );
      throw billingConflict("BILLING_QUOTE_CHANGED");
    }
    if (!url) throw billingConflict("BILLING_REDIRECT_INVALID");
    await db("hall_billing_account")
      .where({ id: a.id })
      .update({ checkout_id: session.id, checkout_key: key });
    return { url };
  }
  if (!a.stripe_subscription_id)
    throw billingInvalid("BILLING_SUBSCRIPTION_REQUIRED");
  const sub = await stripe.subscriptions.retrieve(a.stripe_subscription_id);
  if (c.action === "change") {
    if (
      !["active", "trialing"].includes(a.status) ||
      sub.pending_update ||
      sub.cancel_at_period_end
    )
      throw billingConflict("BILLING_CHANGE_NOT_AVAILABLE");
    const target = await selectedPrice(db, stripe, c.price_id, mode, key);
    const current = await db("hall_billing_price")
      .where({ id: a.price_id })
      .first();
    if (current.id === target.id) return { unchanged: true };
    const downgrade =
      current.features.some((f: string) => !target.features.includes(f)) ||
      target.amount / (target.interval === "year" ? 12 : 1) <
        current.amount / (current.interval === "year" ? 12 : 1);
    if (!downgrade) {
      if (sub.schedule) throw billingConflict("BILLING_SCHEDULE_EXISTS");
      return portal(stripe, a, key, target);
    }

    const schedule = await stripe.subscriptionSchedules.create(
      { from_subscription: sub.id },
      opts(key, "schedule"),
    );
    const item = sub.items.data[0];
    await stripe.subscriptionSchedules.update(
      schedule.id,
      {
        end_behavior: "release",
        proration_behavior: "none",
        phases: [
          {
            start_date: item.current_period_start,
            end_date: item.current_period_end,
            items: [{ price: current.stripe_price_id, quantity: 1 }],
            ...(sub.status === "trialing" && sub.trial_end
              ? { trial_end: sub.trial_end }
              : {}),
            discounts: sub.discounts.map((d) => ({ discount: stripeId(d)! })),
            automatic_tax: { enabled: sub.automatic_tax.enabled },
          },
          {
            start_date: item.current_period_end,
            duration: { interval: target.interval, interval_count: 1 },
            items: [{ price: target.stripe_price_id, quantity: 1 }],
            proration_behavior: "none",
            discounts: [],
            automatic_tax: { enabled: sub.automatic_tax.enabled },
          },
        ],
      },
      opts(key, "schedule-update"),
    );
    await db("hall_billing_account")
      .where({ id: a.id })
      .update({ stripe_schedule_id: schedule.id, pending_price_id: target.id });
    return {
      scheduled: true,
      effective_at: new Date(item.current_period_end * 1000).toISOString(),
    };
  }
  if (c.action === "cancel" || c.action === "resume") {
    if (c.action === "cancel" && sub.status === "canceled")
      return { updated: true };
    if (sub.schedule)
      await stripe.subscriptionSchedules.release(
        stripeId(sub.schedule)!,
        {},
        opts(key, "release-schedule"),
      );
    if (c.action === "resume" && sub.status === "paused") {
      await stripe.subscriptions.resume(
        sub.id,
        {
          billing_cycle_anchor: { type: "now" },
          payment_behavior: "resume_on_payment_success",
        },
        opts(key, "resume"),
      );
    } else if (c.action === "cancel" && sub.status === "paused") {
      // A paused trial has no paid period left to preserve.
      await stripe.subscriptions.cancel(sub.id, {}, opts(key, "cancel-paused"));
    } else {
      if (!["active", "trialing", "past_due"].includes(sub.status))
        throw billingConflict("BILLING_SUBSCRIPTION_NOT_RENEWABLE");
      await stripe.subscriptions.update(
        sub.id,
        { cancel_at_period_end: c.action === "cancel" },
        opts(key, "renewal"),
      );
    }
    await syncBillingAccount(db, stripe, a);
    return { updated: true };
  }
  throw billingInvalid("BILLING_COMMAND_INVALID");
}
