import type { Knex } from "knex";
import {
  PaymentProviderError,
  type PaymentProviderAdapter,
  type PaymentEvidence,
  type RefundEvidence,
} from "./types";
export function assertMockAllowed() {
  if (
    process.env.NODE_ENV !== "test" &&
    !(
      process.env.NODE_ENV !== "production" &&
      process.env.HALL_ENABLE_MOCK === "true"
    )
  )
    throw new PaymentProviderError("MOCK_PAYMENT_DISABLED");
}
export function mockAdapter(
  db: Knex,
  origin = "http://localhost:3100",
): PaymentProviderAdapter {
  const verify = async (attempt: any): Promise<PaymentEvidence> => {
    assertMockAllowed();
    const row = await db("hall_mock_transaction")
      .where({ attempt_id: attempt.id })
      .first();
    if (!row) throw new PaymentProviderError("PAYMENT_NOT_FOUND");
    return {
      external_id: row.external_id,
      attempt_id: row.attempt_id,
      amount_fils: row.amount_fils,
      currency: row.currency,
      status: row.status,
      failure_kind:
        row.status === "failed"
          ? "issuer_decline"
          : row.status === "cancelled"
            ? "cancelled"
            : undefined,
      captured_at:
        row.status === "captured"
          ? new Date(row.updated_at).toISOString()
          : undefined,
    };
  };
  const create = async (a: any) => {
    assertMockAllowed();
    return {
      external_id: `mock_${a.id}`,
      checkout_url: `${origin}/payment/${a.id}`,
      status: "pending" as const,
    };
  };
  const refund = async (r: any, a: any): Promise<RefundEvidence> => {
    assertMockAllowed();
    const evidence = await verify(a);
    if (
      evidence.status !== "captured" ||
      r.amount_fils <= 0 ||
      r.amount_fils > a.amount_fils
    )
      throw new PaymentProviderError("INVALID_REFUND");
    return {
      external_id: `mock_refund_${r.id}`,
      refund_id: r.id,
      charge_id: a.external_id,
      amount_fils: r.amount_fils,
      currency: "AED",
      status: "succeeded",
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
      splitPayouts: false,
      settlementLookup: false,
    },
    validateConfiguration: async () => {
      try {
        assertMockAllowed();
        return { valid: true, errors: [] };
      } catch {
        return { valid: false, errors: ["MOCK_PAYMENT_DISABLED"] };
      }
    },
    createPaymentIntent: create,
    getCheckoutSession: create,
    verifyPayment: verify,
    getPaymentStatus: verify,
    parseAndVerifyWebhook: unsupported,
    capturePayment: unsupported,
    cancelPayment: unsupported,
    refundPayment: refund,
    getRefundStatus: refund,
    getSettlementStatus: async () => ({ supported: false }),
    healthCheck: async () => {
      assertMockAllowed();
      return { ok: true, code: "LOCAL_SIMULATOR_READY" };
    },
  };
}
