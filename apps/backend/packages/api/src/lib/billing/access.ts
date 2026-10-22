import type { MedusaContainer } from "@medusajs/framework/types";
import type { Knex } from "knex";
import { accessDb } from "../staff-session";
import { loadPrincipal, forbidden } from "../staff-access";
import { canAccess } from "../../modules/hall-access/policy";
import {
  activeBillingMode,
  type BillingActor,
  type BillingMode,
} from "./schema";
import { billingConflict } from "./stripe";

export async function billingPermission(
  container: MedusaContainer,
  actor: BillingActor,
  account?: { venue_id: string; vendor_id: string },
) {
  const p = await loadPrincipal(
    container,
    actor.actorType,
    actor.actorId,
    actor.mfaVerified,
  );
  const admin = canAccess(p, "platform.manage", {
    venueId: null,
    vendorId: null,
  });
  if (
    !admin &&
    (!account ||
      !canAccess(p, "billing.manage", {
        venueId: account.venue_id,
        vendorId: account.vendor_id,
      }))
  )
    throw forbidden();
  return admin;
}
export function billingEntitlements(
  account: any,
  price: any,
  now = Date.now(),
): string[] {
  if (!account) return ["menu", "ordering", "reporting"]; // Existing locations are enrolled explicitly.
  const time = (value: unknown) =>
    value ? new Date(value as string).getTime() : 0;
  const allowed =
    (account.status === "trialing" && time(account.trial_end) > now) ||
    (account.status === "active" && time(account.paid_until) > now) ||
    (account.status === "past_due" &&
      time(account.past_due_since) > 0 &&
      now < time(account.past_due_since) + 7 * 86400000);
  return allowed ? price?.features || [] : [];
}
export async function locationFeatures(
  db: Knex,
  vendorId: string,
  mode: BillingMode = activeBillingMode(),
) {
  const a = await db("hall_billing_account")
    .where({ vendor_id: vendorId, mode })
    .first();
  const p = a?.price_id
    ? await db("hall_billing_price").where({ id: a.price_id }).first()
    : null;
  return billingEntitlements(a, p);
}
export async function locationFeatureMap(db: Knex, vendorIds: string[]) {
  const rows = await db("hall_billing_account as a")
    .leftJoin("hall_billing_price as p", "p.id", "a.price_id")
    .where("a.mode", activeBillingMode())
    .whereIn("a.vendor_id", vendorIds)
    .select("a.*", "p.features");
  return new Map(
    vendorIds.map((id) => {
      const row = rows.find((r) => r.vendor_id === id);
      return [id, billingEntitlements(row, row)] as const;
    }),
  );
}
export async function requireBillingFeature(
  db: Knex,
  vendorId: string,
  feature: string,
) {
  if (!(await locationFeatures(db, vendorId)).includes(feature))
    throw billingConflict("SUBSCRIPTION_FEATURE_REQUIRED");
}
export async function billingAccount(
  container: MedusaContainer,
  actor: BillingActor,
  id: string,
  mode: BillingMode,
) {
  const account = await accessDb(container)("hall_billing_account")
    .where({ id, mode })
    .first();
  if (!account) throw forbidden();
  await billingPermission(container, actor, account);
  return account;
}
