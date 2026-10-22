import type Stripe from "stripe";
import type { Knex } from "knex";
import { stripeId, safeStripeUrl, billingConflict } from "./stripe";

const date = (seconds: number | null | undefined) =>
  seconds ? new Date(seconds * 1000) : null;
const terminal = new Set(["canceled", "incomplete_expired"]);
export async function syncBillingAccount(
  db: Knex,
  stripe: Stripe,
  account: any,
) {
  if (!account.stripe_customer_id) return account;
  // Always retrieve authoritative state, including after an older webhook arrives.
  const candidates = await stripe.subscriptions.list({
    customer: account.stripe_customer_id,
    status: "all",
    limit: 100,
  });
  const own = candidates.data.filter(
    (s) => s.metadata.trayza_account === account.id,
  );
  if (
    candidates.data.some(
      (s) =>
        !terminal.has(s.status) && s.metadata.trayza_account !== account.id,
    )
  )
    throw billingConflict("BILLING_ACCOUNT_MISMATCH");
  const running = own.filter((s) => !terminal.has(s.status));
  if (running.length > 1)
    throw billingConflict("BILLING_DUPLICATE_SUBSCRIPTION_REVIEW");
  const found =
    running[0] || own.find((s) => s.id === account.stripe_subscription_id);
  if (!found) {
    if (account.stripe_subscription_id)
      throw billingConflict("BILLING_SUBSCRIPTION_MISSING");
    await db("hall_billing_account")
      .where({ id: account.id })
      .update({
        last_synced_at: new Date(),
        next_sync_at: new Date(Date.now() + 5 * 60000),
        sync_error: null,
      });
    return account;
  }
  const sub = await stripe.subscriptions.retrieve(found.id, {
    expand: ["latest_invoice"],
  });
  if (
    sub.livemode !== (account.mode === "live") ||
    stripeId(sub.customer) !== account.stripe_customer_id ||
    sub.metadata.trayza_account !== account.id
  )
    throw billingConflict("BILLING_ACCOUNT_MISMATCH");
  if (sub.items.data.length !== 1 || sub.items.data[0].quantity !== 1)
    throw billingConflict("BILLING_SUBSCRIPTION_SHAPE_CHANGED");
  const item = sub.items.data[0];
  const price = await db("hall_billing_price")
    .where({ stripe_price_id: item.price.id, mode: account.mode })
    .first();
  if (!price) throw billingConflict("BILLING_UNKNOWN_PRICE");
  const invoice =
    sub.latest_invoice && typeof sub.latest_invoice !== "string"
      ? sub.latest_invoice
      : null;
  const paid =
    sub.status === "active" &&
    invoice?.status === "paid" &&
    !sub.pause_collection;
  const priorPaidUntil =
    sub.id === account.stripe_subscription_id && sub.status !== "trialing"
      ? account.paid_until
      : null;
  const priorPriceId = priorPaidUntil ? account.price_id : null;
  const pastDue = sub.status === "past_due" && !!priorPaidUntil;
  const scheduleId = stripeId(sub.schedule);
  let pendingPrice: string | null = null;
  if (scheduleId) {
    const schedule = await stripe.subscriptionSchedules.retrieve(scheduleId);
    const next = schedule.phases.find(
      (p) => p.start_date >= item.current_period_end,
    );
    if (next?.items.length === 1)
      pendingPrice =
        (
          await db("hall_billing_price")
            .where({
              stripe_price_id: stripeId(next.items[0].price),
              mode: account.mode,
            })
            .first()
        )?.id || null;
  }
  const values = {
    stripe_subscription_id: sub.id,
    price_id:
      paid || sub.status === "trialing" || !priorPaidUntil
        ? price.id
        : priorPriceId,
    status: sub.pause_collection ? "paused" : sub.status,
    trial_end: date(sub.trial_end),
    trial_started_at: account.trial_started_at || date(sub.trial_start),
    paid_until: paid ? date(item.current_period_end) : priorPaidUntil,
    period_end: date(item.current_period_end),
    past_due_since: pastDue
      ? account.past_due_since ||
        new Date(
          Math.min(
            new Date(priorPaidUntil).getTime(),
            invoice?.created ? invoice.created * 1000 : Date.now(),
          ),
        )
      : null,
    cancel_at_period_end: sub.cancel_at_period_end,
    pending_price_id:
      !paid && priorPaidUntil && priorPriceId !== price.id
        ? price.id
        : pendingPrice,
    stripe_schedule_id: scheduleId,
    last_synced_at: new Date(),
    next_sync_at: new Date(Date.now() + 5 * 60000),
    sync_error: null,
    updated_at: new Date(),
    version: db.raw("version + 1"),
  };
  await db("hall_billing_account").where({ id: account.id }).update(values);
  const invoices = await stripe.invoices.list({
    customer: account.stripe_customer_id,
    limit: 24,
  });
  for (const inv of invoices.data) {
    const invoiceSub = stripeId(inv.parent?.subscription_details?.subscription);
    if (
      !own.some((s) => s.id === invoiceSub) ||
      inv.livemode !== (account.mode === "live")
    )
      continue;
    const row = {
      account_id: account.id,
      number: inv.number,
      status: inv.status || "draft",
      amount_due: inv.amount_due,
      amount_paid: inv.amount_paid,
      currency: inv.currency,
      hosted_url: safeStripeUrl(inv.hosted_invoice_url, "invoice"),
      pdf_url: safeStripeUrl(inv.invoice_pdf, "invoice"),
      created_at: date(inv.created),
    };
    await db("hall_billing_invoice")
      .insert({ id: inv.id, ...row })
      .onConflict("id")
      .merge(row);
  }
  return await db("hall_billing_account").where({ id: account.id }).first();
}
