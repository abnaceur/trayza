import { z } from "@medusajs/framework/zod";
import { menuId } from "./menu-schema";
export const qrToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const cartLineSchema = z
  .object({
    line_id: z.string().uuid(),
    item_id: menuId,
    quantity: z.number().int().min(1).max(20),
    selected: z.record(menuId, z.array(menuId).max(30)),
    notes: z
      .string()
      .trim()
      .max(500)
      .refine((s) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s)),
  })
  .strict();
export type CartLine = z.infer<typeof cartLineSchema>;
const contact = z
  .object({
    name: z.string().trim().max(100),
    phone: z.union([z.literal(""), z.string().regex(/^\+[1-9]\d{7,14}$/)]),
    email: z.union([z.literal(""), z.string().email().max(254)]),
  })
  .strict();
export const cartCommandSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("read"), token: qrToken }).strict(),
  z
    .object({
      action: z.literal("replace"),
      token: qrToken,
      cart_id: menuId,
      key: z.string().uuid(),
      version: z.number().int().positive(),
      items: z
        .array(cartLineSchema)
        .max(50)
        .refine(
          (lines) =>
            new Set(lines.map((l) => l.line_id)).size === lines.length &&
            lines.reduce((n, l) => n + l.quantity, 0) <= 100,
        ),
      fulfillment: z.enum(["table_delivery", "pickup"]),
    })
    .strict(),
  z
    .object({
      action: z.literal("prepare"),
      token: qrToken,
      cart_id: menuId,
      key: z.string().uuid(),
      version: z.number().int().positive(),
      quote_hash: z.string().regex(/^[a-f0-9]{64}$/),
      contact,
      locale: z.enum(["en", "ar"]),
      accept_terms: z.literal(true),
    })
    .strict(),
]);
export type CartCommand = z.infer<typeof cartCommandSchema>;
