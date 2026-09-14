import { z } from "zod";
const rate = z.number().int().min(0).max(10000),
  fils = z.number().int().min(0).max(10000000);
export const paymentSettingsSchema = z
  .object({
    currency: z.literal("AED"),
    checkout_mode: z.enum(["all_merchant_methods", "cards_only"]),
    capture_mode: z.literal("automatic"),
    timeout_minutes: z.number().int().min(5).max(60),
    merchant_of_record: z.enum(["venue", "restaurant"]),
    settlement_mode: z.enum(["venue", "provider_split", "restaurant"]),
    commission_bps: rate,
    commission_fixed_fils: fils,
    service_fee_fils: fils,
    service_fee_vat_bps: z.union([z.literal(0), z.literal(500)]),
    service_fee_includes_vat: z.boolean(),
    provider_fee_treatment: z.enum(["venue", "proportional_vendor"]),
    vendor_overrides: z.record(
      z.string().max(100),
      z
        .object({
          commission_bps: rate,
          commission_fixed_fils: fils,
          destination_id: z
            .string()
            .regex(/^[A-Za-z0-9_-]*$/)
            .max(100),
        })
        .strict(),
    ),
    methods: z
      .array(z.enum(["card", "apple_pay", "google_pay"]))
      .min(1)
      .max(3),
    statement_hour: z.number().int().min(0).max(23),
    terms_version: z.string().min(1).max(80),
    terms_en: z.string().min(20).max(10000),
    terms_ar: z.string().min(20).max(10000),
    refund_en: z.string().min(20).max(5000),
    refund_ar: z.string().min(20).max(5000),
    privacy_en: z.string().min(20).max(10000),
    privacy_ar: z.string().min(20).max(10000),
    invoice_mode: z
      .enum(["receipt", "venue_simplified_tax_invoice", "restaurant_simplified_tax_invoice"])
      .default("receipt"),
    invoice_model_approved: z.boolean().default(false),
    merchant_legal_name: z.string().trim().min(1).max(200),
    merchant_address: z.string().trim().max(1000),
    merchant_trn: z.string().regex(/^$|^\d{15}$/),
    merchant_support_email: z.string().email(),
    provider_approval_reference: z.string().max(500),
    merchant_model_approved: z.boolean(),
    policies_approved: z.boolean(),
    methods_confirmed: z.boolean(),
    split_approved: z.boolean(),
  })
  .strict()
  .refine(
    (s) =>
      new Set(s.methods).size === s.methods.length &&
      (!(s.checkout_mode === "cards_only") ||
        (s.methods.length === 1 && s.methods[0] === "card")),
  );
export type PaymentSettings = z.infer<typeof paymentSettingsSchema>;
export const paymentCommandSchema = z
  .object({
    venue_id: z.string().min(1).max(100),
    key: z.string().uuid(),
    reason: z.string().trim().min(3).max(500),
    password: z.string().min(1).max(1024),
    command: z.discriminatedUnion("action", [
      z.object({
        action: z.literal("policy"),
        expected_version: z.number().int().nonnegative(),
        allowed_providers: z.array(z.enum(["tap", "ziina"])).min(1).max(2),
        default_provider: z.enum(["tap", "ziina"]),
        vendor_setup_enabled: z.boolean(),
      }).strict(),
      z
        .object({
          action: z.literal("save"),
          vendor_id: z.string().min(1).max(100).nullable().optional(),
          expected_version: z.number().int().nonnegative(),
          provider: z.enum(["mock", "tap"]),
          mode: z.enum(["test", "live"]),
          merchant_id: z
            .string()
            .regex(/^[A-Za-z0-9_-]*$/)
            .max(100),
          secret: z.string().max(500).optional(),
          secret_reference: z
            .string()
            .regex(/^HALL_TAP_SECRET_[A-Z0-9_]+$/)
            .max(120)
            .optional(),
          copy_secret_from: z.string().max(100).optional(),
          sandbox_evidence_from: z.string().max(100).optional(),
          settings: paymentSettingsSchema,
        })
        .strict(),
      z
        .object({ action: z.literal("validate"), id: z.string().max(100) })
        .strict(),
      z
        .object({ action: z.literal("activate"), id: z.string().max(100) })
        .strict(),
      z
        .object({ action: z.literal("deactivate"), id: z.string().max(100) })
        .strict(),
    ]),
  })
  .strict();
export function defaultPaymentSettings(): PaymentSettings {
  return {
    currency: "AED",
    checkout_mode: "all_merchant_methods",
    capture_mode: "automatic",
    timeout_minutes: 30,
    merchant_of_record: "venue",
    settlement_mode: "venue",
    commission_bps: 1000,
    commission_fixed_fils: 0,
    service_fee_fils: 0,
    service_fee_vat_bps: 500,
    service_fee_includes_vat: true,
    provider_fee_treatment: "venue",
    vendor_overrides: {},
    methods: ["card"],
    statement_hour: 3,
    terms_version: "pilot-draft-v1",
    terms_en:
      "Draft ordering terms. Venue approval is required before live service.",
    terms_ar: "شروط طلب تجريبية. تلزم موافقة القاعة قبل بدء الخدمة الفعلية.",
    refund_en:
      "Contact venue staff to request a refund for an affected kitchen order.",
    refund_ar:
      "تواصل مع موظفي القاعة لطلب استرداد المبلغ المتعلق بطلب المطعم المتأثر.",
    privacy_en:
      "Guest details are used to fulfill orders and provide requested receipts and notifications.",
    privacy_ar:
      "تستخدم بيانات الضيف لتنفيذ الطلبات وتوفير الإيصالات والإشعارات المطلوبة.",
    invoice_mode: "receipt",
    invoice_model_approved: false,
    merchant_legal_name: "Fictional training venue",
    merchant_address: "",
    merchant_trn: "",
    merchant_support_email: "support@hall.example",
    provider_approval_reference: "",
    merchant_model_approved: false,
    policies_approved: false,
    methods_confirmed: false,
    split_approved: false,
  };
}
