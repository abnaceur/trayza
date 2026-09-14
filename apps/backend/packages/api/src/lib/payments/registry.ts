import type { MedusaContainer } from "@medusajs/framework/types";
import { accessDb } from "../staff-session";
import { mockAdapter } from "./mock";
import { tapAdapter } from "./tap";
import { resolvePaymentSecret } from "./secrets";
import { PaymentProviderError, type PaymentProviderAdapter } from "./types";
export function paymentOrigins() {
  const origin =
      process.env.HALL_WEB_ORIGIN ||
      (process.env.NODE_ENV !== "production" ? "http://localhost:3100" : ""),
    apiOrigin =
      process.env.HALL_PUBLIC_API_ORIGIN ||
      (process.env.NODE_ENV !== "production" ? "http://localhost:29100" : "");
  for (const value of [origin, apiOrigin]) {
    const u = new URL(value);
    if (
      u.username ||
      u.password ||
      u.pathname !== "/" ||
      u.search ||
      u.hash ||
      (process.env.NODE_ENV === "production" && u.protocol !== "https:")
    )
      throw new PaymentProviderError("PAYMENT_ORIGIN_INVALID");
  }
  return { origin, apiOrigin };
}
export function configuredAdapter(
  container: MedusaContainer,
  configuration: any,
): PaymentProviderAdapter {
  const urls = paymentOrigins();
  if (configuration.provider === "mock") {
    if (configuration.mode !== "test")
      throw new PaymentProviderError("MOCK_LIVE_FORBIDDEN");
    return mockAdapter(accessDb(container), urls.origin);
  }
  if (configuration.provider === "tap")
    return tapAdapter(configuration, resolvePaymentSecret(configuration), urls);
  throw new PaymentProviderError("PAYMENT_PROVIDER_NOT_CONFIGURED");
}
export async function attemptAdapter(container: MedusaContainer, attempt: any) {
  const db = accessDb(container);
  if (!attempt.configuration_id && attempt.provider === "mock")
    return mockAdapter(db, paymentOrigins().origin);
  const config = await db("hall_payment_configuration")
    .where({
      id: attempt.configuration_id,
      venue_id: attempt.venue_id,
      provider: attempt.provider,
    })
    .first();
  if (!config) throw new PaymentProviderError("PAYMENT_CONFIGURATION_MISSING");
  if (config.vendor_id && (
    attempt.snapshot?.payment?.vendor_id !== config.vendor_id ||
    attempt.snapshot?.quote?.vendors?.length !== 1 ||
    attempt.snapshot.quote.vendors[0].id !== config.vendor_id
  )) throw new PaymentProviderError("PROVIDER_MERCHANT_MISMATCH");
  return configuredAdapter(container, config);
}
