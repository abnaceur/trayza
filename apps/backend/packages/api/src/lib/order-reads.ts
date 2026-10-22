import { searchPattern } from "./list-pagination";
import { orderDestinations } from "./order-destinations";
import type { MedusaContainer } from "@medusajs/framework/types";
import { accessDb } from "./staff-session";
export async function kitchenOrders(
  container: MedusaContainer,
  venueId: string,
  vendorId: string,
  cursor?: string,
  page = { limit: 24, offset: 0, q: "", status: "" },
) {
  const db = accessDb(container),
    query = db("hall_vendor_order as v")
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
           .orWhere("m.created_at", ">", new Date(Date.now() - 86400000)),
      )
;
  const counts = await query.clone().groupBy("v.status").select("v.status").count<{ status: string; count: string }[]>({ count: "v.id" });
  const totals: Record<string, number> = Object.fromEntries(counts.map(r => [r.status, Number(r.count)]));
  const done = ["DELIVERED", "COLLECTED", "CANCELLED", "REJECTED"];
  totals.completed = done.reduce((sum, status) => sum + (totals[status] || 0), 0);
  totals.active = counts.reduce((sum, row) => sum + (done.includes(row.status) ? 0 : Number(row.count)), 0);
  if (page.status === "active") query.whereNotIn("v.status", done);
  else if (page.status === "completed") query.whereIn("v.status", done);
  else if (page.status) query.where("v.status", page.status);
  if (page.q) query.where(b => b.whereILike("m.number", searchPattern(page.q)).orWhereILike("m.table_label", searchPattern(page.q)).orWhereILike("m.table_label_ar", searchPattern(page.q)));
  const total = Number((await query.clone().count({ count: "v.id" }).first())?.count || 0);
  const rows = await query.where("v.id", ">", cursor || "").orderBy("v.id", "asc").limit(page.limit + 1).offset(page.offset)
      .select(
        "v.*",
        "m.number",
        "m.table_label",
        "m.table_label_ar",
        "m.fulfillment",
        "m.paid_at",
        "m.created_at as placed_at",
        "m.payment_status",
        "m.payment_method",
        "t.routed_at",
        "t.seen_at",
      );
  const destinations = await orderDestinations(
    db,
    rows.map((r) => r.master_id),
  );
  const orders = rows.slice(0, page.limit).map((r) => ({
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
    placed_at: r.placed_at,
    payment_status: r.payment_status,
    payment_method: r.payment_method,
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
  return { orders, totals, pagination: { total, limit: page.limit, offset: page.offset }, next_cursor: rows.length > page.limit ? rows[page.limit - 1].id : null };
}
