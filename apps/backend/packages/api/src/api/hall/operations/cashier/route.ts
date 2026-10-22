import { listPagination, searchPattern } from "../../../../lib/list-pagination";
import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { MedusaError } from "@medusajs/framework/utils";
import { requirePermission } from "../../../../lib/staff-access";
import { accessDb } from "../../../../lib/staff-session";
import { menuId } from "../../../../lib/menu-schema";
import {
  cashierCommand,
  cashierCommandSchema,
} from "../../../../workflows/cashier-command";
export async function GET(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const venue = menuId.safeParse(req.query.venue_id),
    vendor = menuId.safeParse(req.query.vendor_id),
    cursor = menuId.safeParse(req.query.cursor || "start");
  if (!venue.success || !vendor.success || !cursor.success)
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "INVALID_SCOPE");
  await requirePermission(req, "cashier.collect", {
    venueId: venue.data,
    vendorId: vendor.data,
  });
  const page = listPagination(req.query);
  const query = accessDb(req.scope)("hall_master_order as m")
    .join("hall_vendor_order as v", "v.master_id", "m.id")
    .where({
      "m.venue_id": venue.data,
      "v.vendor_id": vendor.data,
      "m.payment_method": "cashier",
    })
    .whereNull("m.deleted_at")
    .whereNull("v.deleted_at")
    .where((b) =>
      b
        .where("m.payment_status", "unpaid")
        .orWhere("m.paid_at", ">", new Date(Date.now() - 86400000)),
    )
    .whereNotIn("v.status", ["CANCELLED", "REJECTED"]);
  const counts = await query.clone().groupBy("m.payment_status").select("m.payment_status").count<{ payment_status: string; count: string }[]>({ count: "m.id" });
  const totals = Object.fromEntries(counts.map(r => [r.payment_status, Number(r.count)]));
  if (typeof req.query.status === "string" && req.query.status) query.where("m.payment_status", req.query.status);
  if (page.q) query.where(b => b.whereILike("m.number", searchPattern(page.q)).orWhereILike("m.table_label", searchPattern(page.q)));
  const total = Number((await query.clone().count({ count: "m.id" }).first())?.count || 0);
  const rows = await query.where("m.id", ">", (req.query.cursor as string) || "")
    .orderBy("m.id")
    .limit(page.limit + 1).offset(page.offset)
    .select(
      "m.id",
      "m.number",
      "m.table_label",
      "m.fulfillment",
      "m.amount_fils",
      "m.payment_status",
      "m.version",
      "m.created_at",
      "m.paid_at",
      "v.status",
      "v.lines",
    );
  res.setHeader("Cache-Control", "no-store");
  res.json({
    orders: rows.slice(0, page.limit),
    totals,
    pagination: { total, limit: page.limit, offset: page.offset },
    next_cursor: rows.length > page.limit ? rows[page.limit - 1].id : null,
  });
}
export async function POST(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const data = cashierCommandSchema.safeParse(req.body);
  if (!data.success)
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "INVALID_CASHIER_COMMAND",
    );
  const { result } = await cashierCommand(req.scope).run({
    throwOnError: true,
    input: {
      actorType: req.auth_context.actor_type,
      actorId: req.auth_context.actor_id,
      mfaVerified: !!req.auth_context.app_metadata?.hall_mfa,
      data: data.data,
    },
  });
  res.json(result);
}
