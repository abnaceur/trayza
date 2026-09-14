import { z } from "@medusajs/framework/zod";
import { readableAccent } from "./restaurant-theme";
export const menuId = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
const name = z.string().trim().min(1).max(120),
  description = z.string().trim().max(1500),
  version = z.number().int().positive();
export const allergens = [
  "gluten",
  "milk",
  "eggs",
  "fish",
  "crustaceans",
  "molluscs",
  "peanuts",
  "nuts",
  "soy",
  "sesame",
  "celery",
  "mustard",
  "lupin",
  "sulphites",
] as const;
export const dietary = [
  "vegetarian",
  "vegan",
  "halal",
  "gluten_free",
  "dairy_free",
] as const;
const money = z.number().int().min(0).max(1000000);
export const modifierSchema = z
  .object({
    id: menuId,
    name,
    name_ar: name,
    min: z.number().int().min(0).max(30),
    max: z.number().int().min(1).max(30),
    options: z
      .array(
        z
          .object({
            id: menuId,
            name,
            name_ar: name,
            price_fils: money,
            available: z.boolean(),
          })
          .strict(),
      )
      .min(1)
      .max(30),
  })
  .strict()
  .refine(
    (g) =>
      g.min <= g.max &&
      g.max <= g.options.length &&
      new Set(g.options.map((o) => o.id)).size === g.options.length,
    "Invalid modifier limits or repeated option identifiers",
  );
export const itemSchema = z
  .object({
    id: menuId.optional(),
    version: version.optional(),
    category_id: menuId,
    name,
    name_ar: name,
    description,
    description_ar: description,
    price_fils: money,
    vat_bps: z.union([z.literal(0), z.literal(500)]),
    price_includes_vat: z.boolean(),
    image_id: menuId.nullable(),
    modifiers: z
      .array(modifierSchema)
      .max(12)
      .refine(
        (groups) => new Set(groups.map((g) => g.id)).size === groups.length,
        "Repeated modifier groups",
      ),
    allergens: z.array(z.enum(allergens)).max(14),
    dietary: z.array(z.enum(dietary)).max(5),
    available: z.boolean(),
    active: z.boolean(),
    position: z.number().int().min(0).max(10000),
  })
  .strict();
export const menuHours = z.record(
  z.string().regex(/^[0-6]$/),
  z
    .array(
      z
        .object({
          open: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
          close: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
        })
        .strict()
        .refine((h) => h.open < h.close || h.close === "00:00"),
    )
    .max(1),
);
export const menuCommandSchema = z
  .object({
    venue_id: menuId,
    vendor_id: menuId,
    key: z.string().uuid(),
    reason: z.string().trim().min(3).max(500),
    command: z.discriminatedUnion("type", [
      z.object({
        type: z.literal("appearance"), version,
        publish: z.boolean(), image_rights: z.boolean(),
        appearance: z.object({
          theme: z.enum(["fresh", "street", "signature", "cafe"]),
          accent_color: z.string().refine(readableAccent, "Choose a colour with readable white labels"),
          logo_id: menuId.nullable(), cover_id: menuId.nullable(),
        }).strict(),
      }).strict(),
      z
        .object({
          type: z.literal("category"),
          id: menuId.optional(),
          version: version.optional(),
          name,
          name_ar: name,
          position: z.number().int().min(0).max(10000),
          active: z.boolean(),
        })
        .strict(),
      z.object({ type: z.literal("item"), item: itemSchema, import_id: menuId.optional(), import_version: version.optional() }).strict(),
      z.object({ type: z.literal("import_dismiss"), id: menuId, version }).strict(),
      z
        .object({
          type: z.literal("availability"),
          id: menuId,
          version,
          available: z.boolean(),
        })
        .strict(),
      z
        .object({
          type: z.literal("service"),
          version,
          closed: z.boolean(),
          paused_until: z.string().datetime().nullable(),
          pause_reason: z.string().max(300),
          temporary_prep_minutes: z.number().int().min(1).max(180).nullable(),
          temporary_prep_until: z.string().datetime().nullable(),
        })
        .strict(),
      z
        .object({
          type: z.literal("profile"),
          closed_dates: z
            .array(
              z
                .string()
                .regex(/^\d{4}-\d{2}-\d{2}$/)
                .refine((d) => {
                  const parsed = new Date(d);
                  return (
                    !Number.isNaN(parsed.getTime()) &&
                    parsed.toISOString().slice(0, 10) === d
                  );
                }),
            )
            .max(60)
            .default([]),
          version,
          name,
          name_ar: name,
          description,
          description_ar: description,
          cuisine: z.string().max(100),
          cuisine_ar: z.string().max(100),
          logo_id: menuId.nullable(),
          prep_minutes: z.number().int().min(1).max(180),
          hours: menuHours,
          table_delivery: z.boolean(),
          pickup: z.boolean(),
          pickup_instructions: z.string().max(300),
          pickup_instructions_ar: z.string().max(300),
        })
        .strict(),
    ]),
  })
  .strict()
  .refine(
    (d) =>
      d.command.type !== "profile" ||
      d.command.table_delivery ||
      d.command.pickup,
    "Choose a fulfillment mode",
  );
export type MenuCommand = z.infer<typeof menuCommandSchema>;
export type FoodItem = z.infer<typeof itemSchema>;
/** Reused by the server-side cart; guest-submitted prices are never accepted. */
export function priceFoodSelection(
  item: Pick<FoodItem,"price_fils"|"vat_bps"|"price_includes_vat"|"active"|"available"|"modifiers">,
  selected: Record<string, string[]>,
  quantity: number,
) {
  if (
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > 20 ||
    !item.active ||
    !item.available
  )
    throw new Error("ITEM_UNAVAILABLE");
  let unit = item.price_fils;
  for (const key of Object.keys(selected))
    if (!item.modifiers.some((g) => g.id === key))
      throw new Error("UNKNOWN_MODIFIER_GROUP");
  for (const group of item.modifiers) {
    const ids = selected[group.id] || [];
    if (
      !Array.isArray(ids) ||
      new Set(ids).size !== ids.length ||
      ids.length < group.min ||
      ids.length > group.max
    )
      throw new Error("MODIFIER_SELECTION_REQUIRED");
    for (const id of ids) {
      const option = group.options.find((o) => o.id === id);
      if (!option?.available) throw new Error("MODIFIER_UNAVAILABLE");
      unit += option.price_fils;
    }
  }
  const base = BigInt(unit) * BigInt(quantity),
    rate = BigInt(item.vat_bps),
    round = (n: bigint, d: bigint) => (n + d / 2n) / d;
  const tax = item.price_includes_vat
    ? round(base * rate, 10000n + rate)
    : round(base * rate, 10000n);
  const gross = item.price_includes_vat ? base : base + tax;
  if (gross > 100000000n) throw new Error("ORDER_LIMIT_EXCEEDED");
  return {
    unit_fils: unit,
    quantity,
    subtotal_fils: Number(gross - tax),
    vat_fils: Number(tax),
    total_fils: Number(gross),
  };
}
