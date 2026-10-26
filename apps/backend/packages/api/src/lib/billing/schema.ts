import { z } from "zod";
export const billingMode = z.enum(["sandbox", "live"]);
export type BillingMode = z.infer<typeof billingMode>;
export const feature = z.enum(["menu", "ordering", "reporting"]);
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
export const billingCommandSchema = z
  .object({
    key: z.string().uuid(),
    mode: billingMode.default("sandbox"),
    reason: z.string().trim().min(3).max(500),
    password: z.string().min(1).max(1024).optional(),
    command: z.discriminatedUnion("action", [
      z
        .object({
          action: z.literal("plan"),
          code: id,
          expected_version: z.number().int().min(0),
          name: z.string().trim().min(1).max(100),
          name_ar: z.string().trim().min(1).max(100),
          description: z.string().trim().max(300),
          description_ar: z.string().trim().max(300),
          features: z.array(feature).min(1).max(3),
          published: z.boolean(),
          monthly: z.number().int().min(100).max(100000000).nullable(),
          annual: z.number().int().min(100).max(100000000).nullable(),
        })
        .strict(),
      z.object({ action: z.literal("publish"), plan_code: id }).strict(),
      z
        .object({
          action: z.literal("offer"),
          code: z
            .string()
            .trim()
            .regex(/^[A-Za-z0-9-]{3,40}$/)
            .transform((v) => v.toUpperCase()),
          title: z.string().trim().min(1).max(100),
          title_ar: z.string().trim().min(1).max(100),
          kind: z.enum(["percent", "amount"]),
          value: z.number().int().positive().max(100000000),
          duration: z.enum(["once", "repeating", "forever"]),
          months: z.number().int().min(1).max(36).nullable(),
          plan_codes: z.array(id).min(1).max(20),
          starts_at: z.string().datetime(),
          ends_at: z.string().datetime(),
          max_redemptions: z.number().int().positive().max(100000),
          first_purchase: z.boolean(),
          published: z.boolean(),
        })
        .strict(),
      z.object({ action: z.literal("disable_offer"), offer_id: id }).strict(),
      z.object({ action: z.literal("self_enroll"), vendor_id: id }).strict(),
      z
        .object({
          action: z.literal("enroll"),
          vendor_id: id,
          email: z.string().email().max(254),
        })
        .strict(),
      z
        .object({ action: z.literal("trial"), account_id: id, price_id: id })
        .strict(),
      z
        .object({
          action: z.literal("checkout"),
          account_id: id,
          price_id: id,
          promotion_code: z.string().trim().max(40).default(""),
          quote_id: z
            .string()
            .regex(/^[a-f0-9]{64}$/)
            .optional(),
        })
        .strict(),
      z.object({ action: z.literal("portal"), account_id: id }).strict(),
      z
        .object({ action: z.literal("change"), account_id: id, price_id: id })
        .strict(),
      z.object({ action: z.literal("cancel"), account_id: id }).strict(),
      z.object({ action: z.literal("resume"), account_id: id }).strict(),
      z.object({ action: z.literal("sync"), account_id: id }).strict(),
      z
        .object({
          action: z.literal("resolve_review"),
          command_id: z.string().uuid(),
          provider_checked: z.literal(true),
        })
        .strict(),
    ]),
  })
  .strict();
export type BillingCommand = z.infer<typeof billingCommandSchema>;
export type BillingActor = {
  actorType: string;
  actorId: string;
  identityId?: string;
  mfaVerified: boolean;
};
export const adminActions = new Set([
  "plan",
  "publish",
  "offer",
  "disable_offer",
  "enroll",
  "trial",
  "resolve_review",
]);
export function activeBillingMode(): BillingMode {
  return process.env.HALL_BILLING_MODE === "live" ||
    (!process.env.HALL_BILLING_MODE && process.env.NODE_ENV === "production")
    ? "live"
    : "sandbox";
}
