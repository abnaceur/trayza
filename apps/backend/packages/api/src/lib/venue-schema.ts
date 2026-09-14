import { readableAccent } from "./brand-color";
import { z } from "@medusajs/framework/zod";
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
const name = z.string().trim().min(1).max(100);
const version = z.number().int().positive();
const hours = z.record(
  z.string().regex(/^[0-6]$/),
  z
    .array(
      z
        .object({
          open: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
          close: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
        })
        .strict()
        .refine(
          (v) => v.open < v.close || v.close === "00:00",
          "Use separate daily ranges for overnight service",
        ),
    )
    .max(1),
);
export const venueCommandSchema = z
  .object({
    venue_id: id,
    key: z.string().uuid(),
    reason: z.string().trim().min(3).max(500),
    command: z
      .discriminatedUnion("type", [
        z
          .object({
            type: z.literal("profile"),
            allowed_vat_bps: z
              .array(z.union([z.literal(0), z.literal(500)]))
              .min(1)
              .max(2)
              .default([0, 500]),
            price_tax_mode: z
              .enum(["either", "included", "excluded"])
              .default("either"),
            version,
            name,
            name_ar: name,
            accent_color: z
              .string()
              .default("#97452d")
              .refine(
                readableAccent,
                "Choose a darker accent for readable buttons",
              ),
            logo_asset_id: id.nullable().default(null),
            address: z.string().trim().max(300),
            address_ar: z.string().trim().max(300),
            support_email: z.union([
              z.literal(""),
              z.string().email().max(254),
            ]),
            tax_registration_number: z.union([
              z.literal(""),
              z.string().regex(/^\d{15}$/),
            ]),
            ordering_open: z.boolean(),
            closure_message: z.string().max(300),
            table_delivery: z.boolean(),
            pickup: z.boolean(),
            hours,
          })
          .strict(),
        z
          .object({
            type: z.literal("zone"),
            id: id.optional(),
            version: version.optional(),
            name,
            name_ar: name,
            active: z.boolean(),
          })
          .strict(),
        z
          .object({
            type: z.literal("table"),
            id: id.optional(),
            version: version.optional(),
            zone_id: id,
            label: name,
            label_ar: name,
            active: z.boolean(),
          })
          .strict(),
        z
          .object({
            type: z.literal("qr.rotate"),
            table_id: id,
            version,
            expires_at: z.string().datetime().nullable(),
          })
          .strict(),
        z
          .object({ type: z.literal("qr.revoke"), table_id: id, version })
          .strict(),
      ])
      .refine(
        (v) => v.type !== "profile" || v.table_delivery || v.pickup,
        "Choose at least one fulfillment mode",
      ),
  })
  .strict();
export type VenueCommand = z.infer<typeof venueCommandSchema>;
export function isOpenAt(
  hours: Record<string, { open: string; close: string }[]>,
  now = new Date(),
  closedDates: string[] = [],
): boolean {
  const dateParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dubai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const date = ["year", "month", "day"]
    .map((k) => dateParts.find((p) => p.type === k)?.value)
    .join("-");
  if (closedDates.includes(date)) return false;
  if (Object.keys(hours).length === 0) return true;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Dubai",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const read = (type: string) =>
    parts.find((p) => p.type === type)?.value || "";
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(
    read("weekday"),
  );
  const time = `${read("hour")}:${read("minute")}`;
  return (hours[String(day)] || []).some(
    (h) => time >= h.open && time < (h.close === "00:00" ? "24:00" : h.close),
  );
}
