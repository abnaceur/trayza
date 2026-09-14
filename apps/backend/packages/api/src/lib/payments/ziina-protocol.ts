import { createHmac, timingSafeEqual } from "node:crypto";

/** Pure protocol checks shared by the adapter and contract tests. */
export function verifyZiinaSignature(
  raw: Buffer,
  signature: unknown,
  secret: string,
) {
  if (
    !secret ||
    raw.length > 256000 ||
    typeof signature !== "string" ||
    !/^[a-f\d]{64}$/i.test(signature)
  )
    throw new Error("WEBHOOK_SIGNATURE_INVALID");
  const expected = createHmac("sha256", secret).update(raw).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature, "hex")))
    throw new Error("WEBHOOK_SIGNATURE_INVALID");
}

export function verifyZiinaPayment(
  data: any,
  expected: { account_id: string; external_id?: string; amount_fils: number },
) {
  if (!data || data.account_id !== expected.account_id)
    throw new Error("PROVIDER_MERCHANT_MISMATCH");
  if (
    typeof data.id !== "string" ||
    !/^[a-f\d-]{36}$/i.test(data.id) ||
    (expected.external_id && data.id !== expected.external_id)
  )
    throw new Error("PROVIDER_REFERENCE_MISMATCH");
  if (
    !Number.isSafeInteger(data.amount) ||
    data.amount !== expected.amount_fils ||
    data.currency_code !== "AED" ||
    (data.tip_amount ?? 0) !== 0
  )
    throw new Error("PROVIDER_AMOUNT_MISMATCH");
  if (
    ![
      "requires_payment_instrument",
      "requires_user_action",
      "pending",
      "completed",
      "failed",
      "canceled",
    ].includes(data.status)
  )
    throw new Error("PROVIDER_STATUS_INVALID");
  return data.status === "completed"
    ? "captured"
    : data.status === "failed"
      ? "failed"
      : data.status === "canceled"
        ? "cancelled"
        : "pending";
}

export function ziinaCheckoutUrl(value: unknown): string {
  if (typeof value !== "string") throw new Error("CHECKOUT_URL_REJECTED");
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    !(url.hostname === "ziina.com" || url.hostname.endsWith(".ziina.com"))
  )
    throw new Error("CHECKOUT_URL_REJECTED");
  return url.toString();
}
