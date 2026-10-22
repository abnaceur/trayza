import { listPagination } from "../../../../lib/list-pagination";
import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { MedusaError } from "@medusajs/framework/utils";
import { menuId } from "../../../../lib/menu-schema";
import { requirePermission } from "../../../../lib/staff-access";
import { accessDb } from "../../../../lib/staff-session";
import {
  retryKitchenRouting,
  retrySchema,
} from "../../../../workflows/retry-routing";
export async function GET(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const venue = menuId.safeParse(req.query.venue_id);
  if (!venue.success)
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "VENUE_REQUIRED");
  await requirePermission(req, "orders.correct", {
    venueId: venue.data,
    vendorId: null,
  });
  const page = listPagination(req.query);
  const query = accessDb(req.scope)("hall_outbox").where({ venue_id: venue.data }).whereNot({ status: "done" });
  const total = Number((await query.clone().count({ count: "id" }).first())?.count || 0);
  const events = await query.orderBy("created_at").orderBy("id").limit(page.limit).offset(page.offset)
    .select("id", "aggregate_id", "kind", "status", "attempts", "available_at", "error_code", "created_at");
  res.setHeader("Cache-Control", "no-store");
  res.json({ events, pagination: { total, limit: page.limit, offset: page.offset } });
}
export async function POST(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const d = retrySchema.safeParse(req.body);
  if (!d.success)
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "INVALID_ROUTING_COMMAND",
    );
  const { result } = await retryKitchenRouting(req.scope).run({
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
