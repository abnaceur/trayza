import Stripe from "stripe";
import type { MedusaContainer } from "@medusajs/framework/types";
import { MedusaError } from "@medusajs/framework/utils";
import { resolveStripeBillingSecret } from "../payments/stripe-billing";
import type { BillingMode } from "./schema";

export const billingInvalid = (message: string) =>
  new MedusaError(MedusaError.Types.INVALID_DATA, message);
export const billingConflict = (message: string) =>
  new MedusaError(MedusaError.Types.CONFLICT, message);
export async function billingStripe(
  container: MedusaContainer,
  mode: BillingMode,
) {
  const secret = await resolveStripeBillingSecret(container, "api", mode);
  if (
    !secret.startsWith(mode === "live" ? "sk_live_" : "sk_test_") &&
    !secret.startsWith(mode === "live" ? "rk_live_" : "rk_test_")
  )
    throw billingInvalid("BILLING_MODE_MISMATCH");
  return new Stripe(secret, {
    maxNetworkRetries: 1,
    timeout: 10000,
    appInfo: { name: "Trayza Billing", version: "1.0.0" },
  });
}
export function billingReturnUrl(accountId?: string) {
  const origin =
    process.env.HALL_WEB_ORIGIN ||
    (process.env.NODE_ENV !== "production" ? "http://127.0.0.1:3100" : "");
  if (!origin) throw billingInvalid("BILLING_ORIGIN_REQUIRED");
  const url = new URL("/subscriptions", origin);
  if (process.env.NODE_ENV === "production" && url.protocol !== "https:")
    throw billingInvalid("BILLING_HTTPS_REQUIRED");
  if (accountId) url.searchParams.set("account", accountId);
  return url.href;
}
export function safeStripeUrl(
  value: string | null | undefined,
  purpose: "checkout" | "portal" | "invoice",
) {
  if (!value) return null;
  const hosts =
    purpose === "checkout"
      ? ["checkout.stripe.com"]
      : purpose === "portal"
        ? ["billing.stripe.com"]
        : ["invoice.stripe.com", "pay.stripe.com", "files.stripe.com"];
  try {
    const u = new URL(value);
    return u.protocol === "https:" &&
      hosts.includes(u.hostname) &&
      !u.username &&
      !u.password
      ? value
      : null;
  } catch {
    return null;
  }
}
export const stripeId = (value: string | { id: string } | null | undefined) =>
  typeof value === "string" ? value : value?.id || null;
