import type { MedusaContainer } from "@medusajs/framework/types";
import { accessDb } from "../staff-session";
import { loadPrincipal } from "../staff-access";
import { canAccess } from "../../modules/hall-access/policy";
import { billingEntitlements } from "./access";
import {
  activeBillingMode,
  type BillingActor,
  type BillingMode,
} from "./schema";
import { readStripeBillingSettings } from "../payments/stripe-billing";

export async function billingCatalog(
  container: MedusaContainer,
  mode: BillingMode = activeBillingMode(),
  admin = false,
) {
  const db = accessDb(container);
  const plans = await db("hall_billing_plan")
    .modify((q) => {
      if (!admin) q.where({ published: true });
    })
    .orderBy("position")
    .orderBy("code");
  const prices = await db("hall_billing_price")
    .where({ mode, current: true })
    .select(
      "id",
      "plan_code",
      "interval",
      "amount",
      "currency",
      "features",
      "stripe_price_id",
    );
  const offers = await db("hall_billing_offer")
    .where({ mode })
    .modify((q) => {
      if (!admin)
        q.where({ active: true, published: true })
          .where("starts_at", "<=", new Date())
          .where("ends_at", ">", new Date());
    })
    .select(
      "id",
      "code",
      "title",
      "title_ar",
      "kind",
      "value",
      "duration",
      "months",
      "plan_codes",
      "starts_at",
      "ends_at",
      "max_redemptions",
      "first_purchase",
      "active",
      "published",
    )
    .orderBy("created_at", "desc")
    .limit(100);
  return {
    mode,
    checkout_ready: await readStripeBillingSettings(container, mode).then(
      (s) => s.storage_ready && s.secret_configured && s.webhook_configured,
    ),
    plans: plans.map((p) => ({
      ...p,
      prices: prices
        .filter((v) => v.plan_code === p.code)
        .map(({ stripe_price_id, ...price }) => ({
          ...price,
          ready: !!stripe_price_id,
        })),
    })),
    offers,
  };
}
export async function readBilling(
  container: MedusaContainer,
  actor: BillingActor,
  mode: BillingMode,
  offset = 0,
) {
  const db = accessDb(container),
    principal = await loadPrincipal(
      container,
      actor.actorType,
      actor.actorId,
      actor.mfaVerified,
    );
  const admin = canAccess(principal, "platform.manage", {
    venueId: null,
    vendorId: null,
  });
  const locations = await db("hall_vendor as v")
    .leftJoin("hall_vendor_menu as m", "m.vendor_id", "v.id")
    .whereNull("v.deleted_at")
    .select("v.id", "v.venue_id", "m.name", "m.name_ar");
  const visible = locations.filter(
    (v) =>
      admin ||
      canAccess(principal, "billing.manage", {
        venueId: v.venue_id,
        vendorId: v.id,
      }),
  );
  const query = db("hall_billing_account")
    .where({ mode })
    .whereIn(
      "vendor_id",
      visible.map((v) => v.id),
    );
  const count = Number(
    (await query.clone().count({ count: "id" }).first())?.count || 0,
  );
  const accounts = await query
    .clone()
    .orderBy("created_at", "desc")
    .limit(24)
    .offset(offset);
  const accountIds = accounts.map((a) => a.id);
  const prices = await db("hall_billing_price")
    .where({ mode })
    .whereIn(
      "id",
      accounts.flatMap((a) => [a.price_id, a.pending_price_id].filter(Boolean)),
    );
  const invoices = await db("hall_billing_invoice")
    .whereIn("account_id", accountIds)
    .orderBy("created_at", "desc")
    .limit(240);
  const commands = await db("hall_billing_command")
    .where({ mode })
    .modify((q) => {
      if (!admin) q.whereIn("resource", accountIds);
    })
    .orderBy("created_at", "desc")
    .limit(40)
    .select(
      "id",
      "resource",
      "actor_type",
      "actor_id",
      "payload",
      "status",
      "error_code",
      "created_at",
      "updated_at",
    );
  return {
    ...(await billingCatalog(container, mode, admin)),
    admin,
    locations: visible,
    accounts: accounts.map((a) => ({
      ...a,
      features: billingEntitlements(
        a,
        prices.find((p) => p.id === a.price_id),
      ),
      price: prices.find((p) => p.id === a.price_id) || null,
      pending_price: prices.find((p) => p.id === a.pending_price_id) || null,
      invoices: invoices.filter((i) => i.account_id === a.id),
      location: visible.find((v) => v.id === a.vendor_id),
    })),
    commands: commands.map((c) => ({
      ...c,
      can_retry:
        c.actor_id === actor.actorId && c.actor_type === actor.actorType,
      payload:
        admin ||
        (c.actor_id === actor.actorId && c.actor_type === actor.actorType)
          ? c.payload
          : null,
    })),
    pagination: { total: count, limit: 24, offset },
    settings: admin ? await readStripeBillingSettings(container, mode) : null,
    active_mode: activeBillingMode(),
  };
}
