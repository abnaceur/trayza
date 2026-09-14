import { createHash } from "node:crypto";
import { z } from "zod";
import { MedusaError } from "@medusajs/framework/utils";
import {
  createStep,
  StepResponse,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { orderTracking } from "../lib/order-tracking";
import { foodCatalog } from "../lib/food-catalog";
import { priceFoodSelection } from "../lib/menu-schema";
import { accessDb } from "../lib/staff-session";
import { guestCart } from "./guest-cart";
export const reorderSchema = z
  .object({
    master_id: z.string().max(100),
    tracking_token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
    key: z.string().uuid(),
    replace_existing: z.boolean().default(false),
    vendor_id: z.string().min(1).max(100).optional(),
  })
  .strict();
const step = createStep(
  "hall-reorder",
  async (
    input: { credential: string | null; data: z.infer<typeof reorderSchema> },
    { container },
  ) => {
    const d = reorderSchema.parse(input.data),
      tracked = await orderTracking(container, d.master_id, d.tracking_token),
      url = tracked.order.reorder_url;
    if (!url)
      throw new MedusaError(MedusaError.Types.NOT_FOUND, "QR_UNAVAILABLE");
    const token = url.split("/q/")[1],
      catalog = await foodCatalog(container, token);
    const { result: boot } = await guestCart(container).run({
      throwOnError: true,
      input: { credential: input.credential, data: { action: "read", token } },
    });
    const credential = boot.issued_token || input.credential;
    if (!credential) throw new Error("GUEST_SESSION_REQUIRED");
    const previous = await accessDb(container)("hall_cart_command")
      .where({ cart_id: boot.cart.id, command_key: d.key })
      .first();
    if (previous)
      return new StepResponse({
        ...boot,
        url,
        needs_confirmation: false,
        skipped: 0,
      });
    const restaurants = tracked.order.quote.vendors;
    if (d.vendor_id && !restaurants.some((v: any) => v.id === d.vendor_id))
      throw new MedusaError(MedusaError.Types.INVALID_DATA, "INVALID_REORDER_RESTAURANT");
    if (restaurants.length > 1 && !d.vendor_id)
      return new StepResponse({ ...boot, url, needs_confirmation: false, skipped: 0,
        restaurants: restaurants.map((v: any) => ({ id: v.id, name: v.name, name_ar: v.name_ar })),
        needs_restaurant_selection: true });
    if (boot.cart.items.length && !d.replace_existing)
      return new StepResponse({
        ...boot,
        url,
        needs_confirmation: true,
        skipped: 0,
      });
    if (boot.cart.status !== "open")
      throw new MedusaError(MedusaError.Types.CONFLICT, "PAYMENT_IN_PROGRESS");
    const mode = tracked.order.fulfillment,
      items: any[] = [];
    let skipped = 0;
    for (const old of tracked.order.quote.lines) {
      if (d.vendor_id && old.vendor_id !== d.vendor_id) continue;
      const item = catalog.items.find((i) => i.id === old.item_id),
        vendor = item && catalog.vendors.find((v) => v.id === item.vendor_id);
      try {
        if (
          !item?.available ||
          !vendor?.accepting_orders ||
          !vendor[mode as "table_delivery" | "pickup"]
        )
          throw new Error();
        priceFoodSelection(
          { ...item, active: true },
          old.selected,
          old.quantity,
        );
        const hex = createHash("sha256")
          .update(`${d.key}:${old.line_id}`)
          .digest("hex");
        items.push({
          line_id: `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`,
          item_id: old.item_id,
          quantity: old.quantity,
          selected: old.selected,
          notes: old.notes,
        });
      } catch {
        skipped++;
      }
    }
    if (!items.length)
      return new StepResponse({
        ...boot,
        url,
        needs_confirmation: false,
        skipped,
      });
    const { result: next } = await guestCart(container).run({
      throwOnError: true,
      input: {
        credential,
        data: {
          action: "replace",
          token,
          cart_id: boot.cart.id,
          key: d.key,
          version: boot.cart.version,
          items,
          fulfillment: mode,
        },
      },
    });
    return new StepResponse({
      ...next,
      issued_token: boot.issued_token,
      url,
      needs_confirmation: false,
      skipped,
    });
  },
);
export const reorder = createWorkflow(
  { name: "hall-reorder", store: false },
  function (input: {
    credential: string | null;
    data: z.infer<typeof reorderSchema>;
  }) {
    return new WorkflowResponse(step(input));
  },
);
