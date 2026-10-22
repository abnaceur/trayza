import { listPagination } from "../../../../lib/list-pagination";
import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { MedusaError } from "@medusajs/framework/utils";
import { requirePermission } from "../../../../lib/staff-access";
import { accessDb } from "../../../../lib/staff-session";
import { menuId } from "../../../../lib/menu-schema";
import {
  kitchenHeartbeat,
  heartbeatSchema,
} from "../../../../workflows/kitchen-heartbeat";
export async function GET(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const v = menuId.safeParse(req.query.venue_id);
  if (!v.success)
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "VENUE_REQUIRED");
  await requirePermission(req, "orders.correct", {
    venueId: v.data,
    vendorId: null,
  });
  const settings = await accessDb(req.scope)("hall_operational_settings")
    .where({ venue_id: v.data })
    .first();
  const page = listPagination(req.query);
  const query = accessDb(req.scope)("hall_kitchen_device")
    .where({ venue_id: v.data })
    .whereNull("revoked_at")
    .whereNull("deleted_at");
  const total = Number((await query.clone().count({ count: "id" }).first())?.count || 0);
  const devices = await query
    .orderBy("last_seen_at", "desc")
    .orderBy("id").limit(page.limit).offset(page.offset)
    .select("id", "vendor_id", "label", "last_seen_at");
  res.setHeader("Cache-Control", "no-store");
  res.json({
    pagination: { total, limit: page.limit, offset: page.offset },
    devices: devices.map((d) => ({
      ...d,
      online:
        Date.now() - new Date(d.last_seen_at).getTime() <
        (settings?.offline_seconds || 45) * 1000,
    })),
  });
}
export async function POST(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const d = heartbeatSchema.safeParse(req.body);
  if (!d.success)
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "INVALID_DEVICE_HEARTBEAT",
    );
  const { result } = await kitchenHeartbeat(req.scope).run({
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
