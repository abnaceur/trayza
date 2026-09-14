export type PaymentStatus = "pending" | "captured" | "failed" | "cancelled";
export type PaymentEvidence = {
  external_id: string;
  attempt_id: string;
  amount_fils: number;
  currency: string;
  status: PaymentStatus;
  failure_kind?: "issuer_decline" | "technical" | "cancelled" | "unknown";
  captured_at?: string;
  merchant_id?: string;
  live_mode?: boolean;
  provider_fee_fils?: number;
};
export type RefundEvidence = {
  external_id: string;
  refund_id: string;
  charge_id: string;
  amount_fils: number;
  currency: string;
  status: "pending" | "succeeded" | "failed";
  merchant_id?: string;
  live_mode?: boolean;
};
export type VerifiedWebhook = {
  external_id: string;
  object_type: "charge" | "refund";
  event_key: string;
  safe_payload: Record<string, unknown>;
};
export type PaymentProviderAdapter = {
  capabilities: {
    hostedCheckout: boolean;
    partialRefunds: boolean;
    separateCapture: boolean;
    cancelPending: boolean;
    splitPayouts: boolean;
    settlementLookup: boolean;
  };
  validateConfiguration(): Promise<{ valid: boolean; errors: string[] }>;
  createPaymentIntent(attempt: any): Promise<{
    external_id: string;
    checkout_url: string | null;
    status: PaymentStatus;
  }>;
  getCheckoutSession(attempt: any): Promise<{
    external_id: string;
    checkout_url: string | null;
    status: PaymentStatus;
  }>;
  verifyPayment(attempt: any): Promise<PaymentEvidence>;
  parseAndVerifyWebhook(
    raw: Buffer,
    headers: Record<string, unknown>,
  ): Promise<VerifiedWebhook>;
  capturePayment(attempt: any): Promise<PaymentEvidence>;
  cancelPayment(attempt: any): Promise<PaymentEvidence>;
  refundPayment(refund: any, attempt: any): Promise<RefundEvidence>;
  getRefundStatus(refund: any, attempt: any): Promise<RefundEvidence>;
  getPaymentStatus(attempt: any): Promise<PaymentEvidence>;
  getSettlementStatus(): Promise<{ supported: boolean }>;
  healthCheck(): Promise<{ ok: boolean; code: string }>;
};
export type PaymentAdapter = Pick<PaymentProviderAdapter, "verifyPayment">;
export class PaymentProviderError extends Error {
  constructor(
    public code: string,
    public ambiguous = false,
  ) {
    super(code);
  }
}
