import { orderDestinations } from "./order-destinations";
import type { MedusaContainer } from "@medusajs/framework/types";
import { accessDb } from "./staff-session";
export async function kitchenOrders(
  container: MedusaContainer,
  venueId: string,
  vendorId: string,
  cursor?: string,
) {
  const db = accessDb(container),
    rows = await db("hall_vendor_order as v")
      .join("hall_master_order as m", "m.id", "v.master_id")
      .join("hall_kitchen_ticket as t", "t.vendor_order_id", "v.id")
      .where({ "v.venue_id": venueId, "v.vendor_id": vendorId })
      .where((q) =>
        q
          .whereNotIn("v.status", [
            "DELIVERED",
            "COLLECTED",
            "CANCELLED",
            "REJECTED",
          ])
          .orWhere("m.paid_at", ">", new Date(Date.now() - 86400000)),
      )
      .where("v.id", ">", cursor || "")
      .orderBy("v.id", "asc")
      .limit(101)
      .select(
        "v.*",
        "m.number",
        "m.table_label",
        "m.table_label_ar",
        "m.fulfillment",
        "m.paid_at",
        "t.routed_at",
        "t.seen_at",
      );
  const destinations = await orderDestinations(
    db,
    rows.map((r) => r.master_id),
  );
  const orders = rows.slice(0, 100).map((r) => ({
    id: r.id,
    master_id: r.master_id,
    number: r.number,
    table_label: destinations.get(r.master_id)?.table_label || r.table_label,
    table_label_ar:
      destinations.get(r.master_id)?.table_label_ar || r.table_label_ar,
    fulfillment: r.fulfillment,
    status: r.status,
    version: r.version,
    prep_minutes: r.prep_minutes,
    paid_at: r.paid_at,
    routed_at: r.routed_at,
    seen_at: r.seen_at,
    accepted_at: r.accepted_at,
    ready_at: r.ready_at,
    fulfilled_at: r.fulfilled_at,
    lines: r.lines.map((l: any) => ({
      line_id: l.line_id,
      name: l.name,
      name_ar: l.name_ar,
      quantity: l.quantity,
      notes: l.notes,
      modifiers: l.modifiers.map((m: any) => ({
        name: m.name,
        name_ar: m.name_ar,
      })),
    })),
  }));
  return { orders, next_cursor: rows.length > 100 ? rows[99].id : null };
}
