import { listPagination } from "../../../../lib/list-pagination";
import { orderDestinations } from "../../../../lib/order-destinations";
import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { MedusaError } from "@medusajs/framework/utils";
import { requirePermission } from "../../../../lib/staff-access";
import { accessDb } from "../../../../lib/staff-session";
import { menuId } from "../../../../lib/menu-schema";
import {
  runnerCommand,
  runnerSchema,
} from "../../../../workflows/runner-command";
export async function GET(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const v = menuId.safeParse(req.query.venue_id);
  if (!v.success)
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "VENUE_REQUIRED");
  await requirePermission(req, "fulfillment.read", {
    venueId: v.data,
    vendorId: null,
  });
  const cursor = typeof req.query.cursor === "string" ? req.query.cursor : "";
  if (cursor && !menuId.safeParse(cursor).success)
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "INVALID_CURSOR");
  const db = accessDb(req.scope);
  const page = listPagination(req.query);
  const query = db("hall_vendor_order as v")
    .join("hall_master_order as m", "m.id", "v.master_id")
    .leftJoin("hall_vendor_menu as p", "p.vendor_id", "v.vendor_id")
    .where({ "v.venue_id": v.data, "m.fulfillment": "table_delivery" })
    .whereIn("v.status", ["READY", "OUT_FOR_TABLE_DELIVERY"])
;
  const total = Number((await query.clone().countDistinct({ count: "m.id" }).first())?.count || 0);
  const masters = await query.clone().where("m.id", ">", cursor).select("m.id").groupBy("m.id").orderBy("m.id").limit(page.limit + 1).offset(page.offset);
  const rows = await query.whereIn("m.id", masters.slice(0, page.limit).map(m => m.id)).orderBy("m.id").orderBy("v.id")
    .select(
      "v.id",
      "v.master_id",
      "v.vendor_name",
      "v.vendor_name_ar",
      "v.status",
      "v.version",
      "v.ready_at",
      "v.claimed_by",
      "m.number",
      "m.table_label",
      "m.table_label_ar",
      "p.pickup_instructions",
      "p.pickup_instructions_ar",
    );
  const destinations = await orderDestinations(
    db,
    rows.map((r) => r.master_id),
  );
  res.setHeader("Cache-Control", "no-store");
  res.json({
    orders: rows.map(({ claimed_by, ...r }) => ({
      ...r,
      table_label: destinations.get(r.master_id)?.table_label || r.table_label,
      table_label_ar:
        destinations.get(r.master_id)?.table_label_ar || r.table_label_ar,
      claimed_by_me:
        claimed_by ===
        `${req.auth_context.actor_type}:${req.auth_context.actor_id}`,
    })),
    pagination: { total, limit: page.limit, offset: page.offset },
    next_cursor: masters.length > page.limit ? masters[page.limit - 1].id : null,
    server_time: new Date().toISOString(),
  });
}
export async function POST(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const d = runnerSchema.safeParse(req.body);
  if (!d.success)
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "INVALID_RUNNER_COMMAND",
    );
  const { result } = await runnerCommand(req.scope).run({
    throwOnError: true,
    input: {
      actorType: req.auth_context.actor_type,
      actorId: req.auth_context.actor_id,
      mfaVerified: !!req.auth_context.app_metadata?.hall_mfa,
      data: d.data,
    },
  });
  res.json(result);
}
