import { createHmac, timingSafeEqual } from "node:crypto";
import { fromDecimal, toDecimal } from "../../modules/hall-ordering/finance";
import { payloadHash } from "../canonical-json";
import {
  PaymentProviderError,
  type PaymentEvidence,
  type PaymentProviderAdapter,
  type RefundEvidence,
  type VerifiedWebhook,
} from "./types";
import type { PaymentSettings } from "./schema";
export type TapConfiguration = {
  id: string;
  merchant_id: string;
  mode: "test" | "live";
  settings: PaymentSettings;
};
const scalar = (v: unknown) =>
  typeof v === "string" || typeof v === "number" ? String(v) : "";
export const providerFils = (value: unknown) => {
  try {
    const amount = fromDecimal(scalar(value));
    if (amount > 100000000) throw new Error();
    return amount;
  } catch {
    throw new PaymentProviderError("PROVIDER_AMOUNT_INVALID");
  }
};
export function tapSignature(body: any, secret: string) {
  if (!["charge", "refund"].includes(body?.object) || body.currency !== "AED")
    throw new PaymentProviderError("WEBHOOK_OBJECT_INVALID");
  const id = scalar(body.id),
    amount = toDecimal(providerFils(body.amount)),
    gateway = scalar(body.reference?.gateway),
    payment = scalar(body.reference?.payment),
    status = scalar(body.status),
    created = scalar(
      body.object === "refund" ? body.created : body.transaction?.created,
    );
  if (!id || !payment || !status || !created)
    throw new PaymentProviderError("WEBHOOK_FIELDS_MISSING");
  return createHmac("sha256", secret)
    .update(
      `x_id${id}x_amount${amount}x_currencyAEDx_gateway_reference${gateway}x_payment_reference${payment}x_status${status}x_created${created}`,
    )
    .digest("hex");
}
export function verifyTapWebhook(
  raw: Buffer,
  headers: Record<string, unknown>,
  secret: string,
): VerifiedWebhook {
  if (raw.length > 256000) throw new PaymentProviderError("WEBHOOK_TOO_LARGE");
  let body: any;
  try {
    body = JSON.parse(raw.toString("utf8"));
  } catch {
    throw new PaymentProviderError("WEBHOOK_JSON_INVALID");
  }
  const signature = headers.hashstring;
  if (typeof signature !== "string" || !/^[a-fA-F0-9]{64}$/.test(signature))
    throw new PaymentProviderError("WEBHOOK_SIGNATURE_INVALID");
  const expected = tapSignature(body, secret);
  if (
    !timingSafeEqual(
      Buffer.from(signature, "hex"),
      Buffer.from(expected, "hex"),
    )
  )
    throw new PaymentProviderError("WEBHOOK_SIGNATURE_INVALID");
  return {
    external_id: body.id,
    object_type: body.object,
    event_key: payloadHash({
      id: body.id,
      status: body.status,
      signature: expected,
    }),
    safe_payload: {
      id: body.id,
      object: body.object,
      status: body.status,
      amount_fils: providerFils(body.amount),
      currency: body.currency,
    },
  };
}
export function tapAdapter(
  config: TapConfiguration,
  secret: string,
  urls: { origin: string; apiOrigin: string },
  request: typeof fetch = fetch,
): PaymentProviderAdapter {
  const call = async (path: string, method = "GET", body?: unknown) => {
    let response: Response;
    try {
      response = await request(`https://api.tap.company/v2/${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${secret}`,
          "Content-Type": "application/json",
          lang_code: "en",
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(15000),
        redirect: "error",
      });
    } catch {
      throw new PaymentProviderError(
        "PROVIDER_NETWORK_UNCERTAIN",
        method === "POST",
      );
    }
    if (!response.ok)
      throw new PaymentProviderError(
        response.status === 401 || response.status === 403
          ? "PROVIDER_CREDENTIAL_REJECTED"
          : "PROVIDER_REQUEST_FAILED",
        method === "POST" && response.status >= 500,
      );
    let data: any;
    try {
      const text = await response.text();
      if (text.length > 2000000) throw new Error();
      data = JSON.parse(text);
    } catch {
      throw new PaymentProviderError(
        "PROVIDER_RESPONSE_INVALID",
        method === "POST",
      );
    }
    return data;
  };
  const verifyMerchant = (data: any) => {
    if (
      scalar(data.merchant?.id || data.merchant_id) !== config.merchant_id ||
      data.live_mode !== (config.mode === "live")
    )
      throw new PaymentProviderError("PROVIDER_MERCHANT_MISMATCH");
  };
  const payment = (data: any, attempt: any): PaymentEvidence => {
    verifyMerchant(data);
    if (
      data.object !== "charge" ||
      data.id !== attempt.external_id ||
      scalar(data.reference?.transaction) !== attempt.id
    )
      throw new PaymentProviderError("PROVIDER_REFERENCE_MISMATCH");
    const status =
      data.status === "CAPTURED"
        ? "captured"
        : ["FAILED", "DECLINED", "RESTRICTED", "VOID"].includes(data.status)
          ? "failed"
          : ["CANCELLED", "ABANDONED", "TIMEDOUT"].includes(data.status)
            ? "cancelled"
            : "pending";
    const activity = (data.activities || []).find(
        (a: any) => a.status === "CAPTURED",
      ),
      time = Number(
        activity?.created ||
          data.transaction?.date?.completed ||
          data.transaction?.created,
      );
    if (status === "captured" && !Number.isFinite(new Date(time).getTime()))
      throw new PaymentProviderError("CAPTURE_TIMESTAMP_REQUIRED");
    return {
      external_id: data.id,
      attempt_id: attempt.id,
      amount_fils: providerFils(data.amount),
      currency: data.currency,
      status,
      failure_kind:
        data.status === "DECLINED"
          ? "issuer_decline"
          : status === "cancelled"
            ? "cancelled"
            : status === "failed"
              ? "technical"
              : undefined,
      ...(status === "captured"
        ? { captured_at: new Date(time).toISOString() }
        : {}),
      merchant_id: config.merchant_id,
      live_mode: config.mode === "live",
    };
  };
  const refundEvidence = (
    data: any,
    refund: any,
    attempt: any,
  ): RefundEvidence => {
    verifyMerchant(data);
    if (
      data.object !== "refund" ||
      (data.charge_id || data.charge?.id) !== attempt.external_id ||
      (data.metadata?.hall_refund_id !== refund.id &&
        data.reference?.merchant !== refund.id)
    )
      throw new PaymentProviderError("REFUND_REFERENCE_MISMATCH");
    if (refund.external_id && data.id !== refund.external_id)
      throw new PaymentProviderError("REFUND_REFERENCE_MISMATCH");
    return {
      external_id: data.id,
      refund_id: refund.id,
      charge_id: attempt.external_id,
      amount_fils: providerFils(data.amount),
      currency: data.currency,
      status:
        data.status === "REFUNDED"
          ? "succeeded"
          : ["FAILED", "DECLINED", "REJECTED", "RESTRICTED"].includes(
                data.status,
              )
            ? "failed"
            : "pending",
      merchant_id: config.merchant_id,
      live_mode: config.mode === "live",
    };
  };
  const verify = async (attempt: any) => {
    if (!/^chg_[A-Za-z0-9_-]+$/.test(attempt.external_id || ""))
      throw new PaymentProviderError("PAYMENT_REFERENCE_REQUIRED");
    return payment(
      await call(`charges/${encodeURIComponent(attempt.external_id)}`),
      attempt,
    );
  };
  const create = async (attempt: any) => {
    assertSubmissionWindow(attempt);
    const settings = config.settings;
    if (
      settings.settlement_mode === "provider_split" &&
      !attempt.snapshot.payment?.destinations?.length
    )
      throw new PaymentProviderError("SPLIT_DESTINATIONS_REQUIRED");
    const data = await call("charges/", "POST", {
      amount: Number(toDecimal(attempt.amount_fils)),
      currency: "AED",
      threeDSecure: true,
      save_card: false,
      customer_initiated: true,
      description: "Food hall guest order",
      reference: {
        transaction: attempt.id,
        order: attempt.cart_id,
        idempotent: attempt.id,
      },
      metadata: { hall_attempt_id: attempt.id },
      customer: {
        first_name: attempt.snapshot.guest.name || "Guest",
        ...(attempt.snapshot.guest.email
          ? { email: attempt.snapshot.guest.email }
          : {}),
      },
      merchant: { id: config.merchant_id },
      source: {
        id: settings.checkout_mode === "cards_only" ? "src_card" : "src_all",
      },
      post: { url: `${urls.apiOrigin}/hall/payments/webhooks/${config.id}` },
      redirect: { url: `${urls.origin}/payment/${attempt.id}` },
      transaction: {
        expiry: { period: settings.timeout_minutes, type: "MINUTE" },
      },
      ...(settings.settlement_mode === "provider_split"
        ? {
            destinations: {
              destination: attempt.snapshot.payment.destinations.map(
                (d: any) => ({
                  id: d.id,
                  amount: Number(toDecimal(d.amount_fils)),
                  currency: "AED",
                }),
              ),
            },
          }
        : {}),
    });
    verifyMerchant(data);
    if (
      !/^chg_[A-Za-z0-9_-]+$/.test(data.id || "") ||
      scalar(data.reference?.transaction) !== attempt.id ||
      providerFils(data.amount) !== attempt.amount_fils ||
      data.currency !== "AED"
    )
      throw new PaymentProviderError("PROVIDER_REFERENCE_MISMATCH");
    let url: string | null = null;
    if (data.transaction?.url) {
      const u = new URL(data.transaction.url);
      if (
        u.protocol !== "https:" ||
        u.username ||
        u.password ||
        !(u.hostname === "tap.company" || u.hostname.endsWith(".tap.company"))
      )
        throw new PaymentProviderError("CHECKOUT_URL_REJECTED");
      url = u.toString();
    }
    return {
      external_id: data.id,
      checkout_url: url,
      status: payment(data, { ...attempt, external_id: data.id }).status,
    };
  };
  const unsupported = async () => {
    throw new PaymentProviderError("PROVIDER_CAPABILITY_UNSUPPORTED");
  };
  return {
    capabilities: {
      hostedCheckout: true,
      partialRefunds: true,
      separateCapture: false,
      cancelPending: false,
      splitPayouts: true,
      settlementLookup: false,
    },
    async validateConfiguration() {
      const errors: string[] = [];
      if (
        !/^sk_(test|live)_/.test(secret) ||
        !secret.startsWith(`sk_${config.mode}_`)
      )
        errors.push("CREDENTIAL_MODE_MISMATCH");
      if (!config.merchant_id) errors.push("MERCHANT_REQUIRED");
      if (config.settings.currency !== "AED") errors.push("AED_REQUIRED");
      return { valid: !errors.length, errors };
    },
    createPaymentIntent: create,
    getCheckoutSession: async (a) =>
      a.external_id
        ? {
            external_id: a.external_id,
            checkout_url: a.checkout_url,
            status: (await verify(a)).status,
          }
        : create(a),
    verifyPayment: verify,
    getPaymentStatus: verify,
    parseAndVerifyWebhook: async (raw, headers) =>
      verifyTapWebhook(raw, headers, secret),
    capturePayment: unsupported,
    cancelPayment: unsupported,
    async refundPayment(refund, attempt) {
      assertSubmissionWindow(refund);
      const data = await call("refunds/", "POST", {
        charge_id: attempt.external_id,
        amount: Number(toDecimal(refund.amount_fils)),
        currency: "AED",
        reason: "requested_by_customer",
        description: refund.reason,
        reference: { merchant: refund.id, idempotent: refund.id },
        metadata: { hall_refund_id: refund.id },
        post: { url: `${urls.apiOrigin}/hall/payments/webhooks/${config.id}` },
        ...(config.settings.settlement_mode === "provider_split"
          ? { reverse_destination: true }
          : {}),
      });
      return refundEvidence(data, refund, attempt);
    },
    async getRefundStatus(refund, attempt) {
      if (!/^re_[A-Za-z0-9_-]+$/.test(refund.external_id || ""))
        throw new PaymentProviderError("REFUND_REFERENCE_REQUIRED");
      return refundEvidence(
        await call(`refunds/${encodeURIComponent(refund.external_id)}`),
        refund,
        attempt,
      );
    },
    async getSettlementStatus() {
      return { supported: false };
    },
    async healthCheck() {
      try {
        await call("charges/list", "POST", {
          limit: "1",
          merchants: [config.merchant_id],
        });
        return { ok: true, code: "CONNECTED" };
      } catch (e) {
        return {
          ok: false,
          code:
            e instanceof PaymentProviderError ? e.code : "PROVIDER_UNAVAILABLE",
        };
      }
    },
  };
}

export function assertSubmissionWindow(record: { created_at: string | Date }) {
  const age = Date.now() - new Date(record.created_at).getTime();
  if (!Number.isFinite(age) || age < 0 || age >= 23 * 3600000)
    throw new PaymentProviderError("PROVIDER_IDEMPOTENCY_WINDOW_EXPIRED", true);
}
