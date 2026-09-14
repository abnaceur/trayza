import { z } from "zod";
const id = z.string().regex(/^[A-Za-z0-9_-]{1,100}$/),
  version = z.number().int().positive();
export const operationalCommandSchema = z
  .object({
    venue_id: id,
    key: z.string().uuid(),
    reason: z.string().trim().min(3).max(500),
    command: z.discriminatedUnion("action", [
      z
        .object({
          action: z.literal("settings"),
          version: z.number().int().nonnegative(),
          alert_email: z.union([z.string().email(), z.literal("")]).default(""),
          notification_templates: z
            .record(
              z.enum([
                "confirmation",
                "ready",
                "rejected",
                "refund_requested",
                "refund_succeeded",
                "refund_failed",
              ]),
              z
                .object({ en: z.string().max(1000), ar: z.string().max(1000) })
                .strict(),
            )
            .default({}),
          email_receipts: z.boolean(),
          sms_updates: z.boolean(),
          browser_updates: z.boolean(),
          acknowledgement_seconds: z.number().int().min(15).max(600),
          late_seconds: z.number().int().min(60).max(3600),
          offline_seconds: z.number().int().min(20).max(600),
        })
        .strict(),
      z
        .object({
          action: z.literal("vendor"),
          vendor_id: id,
          version: z.number().int().nonnegative(),
          active: z.boolean(),
          position: z.number().int().min(0).max(100),
          contract_reference: z.string().max(500),
          contact_email: z.string().email(),
        })
        .strict(),
      z
        .object({
          action: z.literal("table"),
          master_id: id,
          version,
          table_id: id,
        })
        .strict(),
      z
        .object({ action: z.literal("refund_request"), vendor_order_id: id })
        .strict(),
      z.object({ action: z.literal("resolve_request"), id }).strict(),
      z.object({ action: z.literal("resolve_issue"), id }).strict(),
      z.object({ action: z.literal("retry_webhook"), id }).strict(),
      z.object({ action: z.literal("retry_notification"), id }).strict(),
      z
        .object({ action: z.literal("test_notification"), vendor_id: id })
        .strict(),
      z
        .object({ action: z.literal("venue_status"), active: z.boolean() })
        .strict(),
    ]),
  })
  .strict();
export const createVendorSchema = z
  .object({
    theme: z.enum(["fresh", "street", "signature", "cafe"]).default("fresh"),
    venue_id: id,
    key: z.string().uuid(),
    reason: z.string().trim().min(3).max(500),
    name: z.string().trim().min(1).max(100),
    name_ar: z.string().trim().min(1).max(100),
    email: z.string().email(),
    contract_reference: z.string().max(500),
    position: z.number().int().min(0).max(100),
  })
  .strict();
