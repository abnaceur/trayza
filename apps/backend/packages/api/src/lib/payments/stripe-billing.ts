import { z } from "zod";
import type { MedusaContainer } from "@medusajs/framework/types";
import { accessDb } from "../staff-session";
import { resolvePaymentSecret } from "./secrets";
import { billingMode, type BillingMode } from "../billing/schema";

export const STRIPE_SANDBOX_ID = "stripe_sandbox";
export const stripeBillingCommandSchema = z
  .object({
    key: z.string().uuid(),
    mode: billingMode.default("sandbox"),
    expected_version: z.number().int().min(0).max(2147483646),
    password: z.string().min(1).max(1024),
    reason: z.string().trim().min(3).max(500),
    command: z.discriminatedUnion("action", [
      z
        .object({
          action: z.literal("save"),
          key_id: z
            .string()
            .trim()
            .max(100)
            .regex(/^(mk_[A-Za-z0-9]+)?$/),
          secret: z
            .string()
            .trim()
            .max(512)
            .regex(/^(sk|rk)_(test|live)_[A-Za-z0-9]{16,}$/)
            .optional(),
          webhook_secret: z
            .string()
            .trim()
            .max(512)
            .regex(/^whsec_[A-Za-z0-9]{16,}$/)
            .optional(),
        })
        .strict(),
      z.object({ action: z.literal("clear") }).strict(),
    ]),
  })
  .strict();
export type StripeBillingCommand = z.infer<typeof stripeBillingCommandSchema>;
export type StripeBillingSettings = {
  mode: BillingMode;
  version: number;
  key_id: string;
  secret_configured: boolean;
  webhook_configured: boolean;
  storage_ready: boolean;
  updated_at: string | null;
};

export async function readStripeBillingSettings(
  container: MedusaContainer,
  mode: BillingMode = "sandbox",
): Promise<StripeBillingSettings> {
  // Select only safe status fields. No ciphertext or secret is returned to clients.
  const row = await accessDb(container)("hall_stripe_billing_configuration")
    .where({ id: `stripe_${mode}` })
    .select(
      "version",
      "key_id",
      "secret_fingerprint",
      "webhook_fingerprint",
      "updated_at",
    )
    .first();
  return {
    mode,
    version: row?.version || 0,
    key_id: row?.key_id || "",
    secret_configured: !!row?.secret_fingerprint,
    webhook_configured: !!row?.webhook_fingerprint,
    storage_ready: /^[a-fA-F0-9]{64}$/.test(
      process.env.HALL_PAYMENT_ENCRYPTION_KEY || "",
    ),
    updated_at: row ? new Date(row.updated_at).toISOString() : null,
  };
}

/** Server-only credential resolver for the subscription integration. No env fallback. */
export async function resolveStripeBillingSecret(
  container: MedusaContainer,
  kind: "api" | "webhook" = "api",
  mode: BillingMode = "sandbox",
) {
  const row = await accessDb(container)("hall_stripe_billing_configuration")
    .where({ id: `stripe_${mode}` })
    .first();
  return resolvePaymentSecret({
    id: `stripe_${mode}:${kind}`,
    secret_ciphertext:
      kind === "api" ? row?.secret_ciphertext : row?.webhook_ciphertext,
    secret_fingerprint:
      kind === "api" ? row?.secret_fingerprint : row?.webhook_fingerprint,
  });
}
