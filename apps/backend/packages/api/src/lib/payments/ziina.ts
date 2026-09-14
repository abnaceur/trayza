import { createHash } from "node:crypto";
import {
  PaymentProviderError,
  type PaymentProviderAdapter,
  type PaymentEvidence,
  type RefundEvidence,
} from "./types";
import {
  verifyZiinaSignature,
  verifyZiinaPayment,
  ziinaCheckoutUrl,
} from "./ziina-protocol";

type Configuration = { id: string; merchant_id: string; mode: "test" | "live" };

/** Requires an approved business OAuth token. Not registered for live checkout yet. */
export function ziinaAdapter(
  config: Configuration,
  accessToken: string,
  webhookSecret: string,
  origin: string,
  request: typeof fetch = fetch,
): PaymentProviderAdapter {
  const call = async (path: string, body?: unknown) => {
    let response: Response;
    try {
      response = await request(`https://api-v2.ziina.com/api/${path}`, {
        method: body ? "POST" : "GET",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(15000),
        redirect: "error",
      });
    } catch {
      throw new PaymentProviderError("PROVIDER_NETWORK_UNCERTAIN", !!body);
    }
    if (!response.ok)
      throw new PaymentProviderError(
        [401, 403].includes(response.status)
          ? "PROVIDER_CREDENTIAL_REJECTED"
          : "PROVIDER_REQUEST_FAILED",
        !!body,
      );
    try {
      const raw = await response.text();
      if (raw.length > 2000000) throw new Error();
      return JSON.parse(raw);
    } catch {
      throw new PaymentProviderError("PROVIDER_RESPONSE_INVALID", !!body);
    }
  };
  const account = async () => {
    const data = await call("account");
    if (
      data.account_id !== config.merchant_id ||
      data.account_type !== "business" ||
      data.status !== "active"
    )
      throw new PaymentProviderError("PROVIDER_MERCHANT_MISMATCH");
  };
  const evidence = (data: any, attempt: any): PaymentEvidence => {
    const status = verifyZiinaPayment(data, {
      account_id: config.merchant_id,
      external_id: attempt.external_id,
      amount_fils: attempt.amount_fils,
    });
    return {
      external_id: data.id,
      attempt_id: attempt.id,
      amount_fils: data.amount,
      currency: data.currency_code,
      status,
      merchant_id: config.merchant_id,
      // The documented response has no capture timestamp or echoed test flag.
      // Do not invent either; production registration remains gated pending verification.
    };
  };
  const verify = async (attempt: any) => {
    if (!attempt.external_id)
      throw new PaymentProviderError("PAYMENT_REFERENCE_REQUIRED");
    return evidence(
      await call(`payment_intent/${encodeURIComponent(attempt.external_id)}`),
      attempt,
    );
  };
  const create = async (attempt: any) => {
    if (config.mode === "live")
      throw new PaymentProviderError("ZIINA_LIVE_NOT_VALIDATED");
    if (!Number.isSafeInteger(attempt.amount_fils) || attempt.amount_fils < 200)
      throw new PaymentProviderError("PROVIDER_MINIMUM_AMOUNT");
    await account();
    const redirect = `${origin}/payment/${encodeURIComponent(attempt.id)}`;
    const data = await call("payment_intent", {
      amount: attempt.amount_fils,
      currency_code: "AED",
      test: true,
      message: "Restaurant order",
      allow_tips: false,
      success_url: redirect,
      cancel_url: redirect,
      failure_url: redirect,
    });
    const result = evidence(data, attempt);
    return {
      external_id: result.external_id,
      status: result.status,
      checkout_url: ziinaCheckoutUrl(data.redirect_url),
    };
  };
  const refundId = (id: string) => {
    // Stable RFC4122-shaped identifier: retries reference the same provider refund.
    const h = createHash("sha256")
      .update(`ziina-refund:${config.id}:${id}`)
      .digest("hex");
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
  };
  const refundEvidence = (
    data: any,
    refund: any,
    attempt: any,
  ): RefundEvidence => {
    if (
      data.id !== refundId(refund.id) ||
      data.payment_intent_id !== attempt.external_id ||
      data.amount !== refund.amount_fils ||
      data.currency_code !== "AED" ||
      !["pending", "completed", "failed"].includes(data.status)
    )
      throw new PaymentProviderError("REFUND_REFERENCE_MISMATCH");
    return {
      external_id: data.id,
      refund_id: refund.id,
      charge_id: attempt.external_id,
      amount_fils: data.amount,
      currency: "AED",
      merchant_id: config.merchant_id,
      status: data.status === "completed" ? "succeeded" : data.status,
    };
  };
  const unsupported = async (): Promise<never> => {
    throw new PaymentProviderError("PROVIDER_CAPABILITY_UNSUPPORTED");
  };
  return {
    capabilities: {
      hostedCheckout: true,
      partialRefunds: true,
      separateCapture: false,
      cancelPending: false,
      splitPayouts: false,
      settlementLookup: false,
    },
    async validateConfiguration() {
      const errors = [
        !accessToken && "PAYMENT_CREDENTIAL_MISSING",
        !webhookSecret && "WEBHOOK_SECRET_REQUIRED",
        !config.merchant_id && "MERCHANT_REQUIRED",
        config.mode === "live" && "ZIINA_LIVE_NOT_VALIDATED",
      ].filter(Boolean) as string[];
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
    async parseAndVerifyWebhook(raw, headers) {
      verifyZiinaSignature(raw, headers["x-hmac-signature"], webhookSecret);
      const body = JSON.parse(raw.toString("utf8"));
      if (
        !["payment_intent.status.updated", "refund.status.updated"].includes(
          body.event,
        ) ||
        typeof body.data?.id !== "string"
      )
        throw new PaymentProviderError("WEBHOOK_OBJECT_INVALID");
      if (
        body.event === "payment_intent.status.updated" &&
        body.data.account_id !== config.merchant_id
      )
        throw new PaymentProviderError("PROVIDER_MERCHANT_MISMATCH");
      return {
        external_id: body.data.id,
        object_type:
          body.event === "refund.status.updated" ? "refund" : "charge",
        event_key: createHash("sha256").update(raw).digest("hex"),
        safe_payload: { id: body.data.id, status: body.data.status },
      };
    },
    capturePayment: unsupported,
    cancelPayment: unsupported,
    async refundPayment(refund, attempt) {
      if (config.mode === "live")
        throw new PaymentProviderError("ZIINA_LIVE_NOT_VALIDATED");
      await verify(attempt);
      return refundEvidence(
        await call("refund", {
          id: refundId(refund.id),
          payment_intent_id: attempt.external_id,
          amount: refund.amount_fils,
          currency_code: "AED",
          test: true,
        }),
        refund,
        attempt,
      );
    },
    async getRefundStatus(refund, attempt) {
      await verify(attempt);
      return refundEvidence(
        await call(`refund/${refundId(refund.id)}`),
        refund,
        attempt,
      );
    },
    async getSettlementStatus() {
      return { supported: false };
    },
    async healthCheck() {
      try {
        await account();
        return { ok: true, code: "CONNECTED" };
      } catch {
        return { ok: false, code: "PROVIDER_CONFIGURATION_UNAVAILABLE" };
      }
    },
  };
}
