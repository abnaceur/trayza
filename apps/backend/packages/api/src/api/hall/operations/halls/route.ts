import { listPagination } from "../../../../lib/list-pagination";
import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { MedusaError } from "@medusajs/framework/utils";
import { requirePermission } from "../../../../lib/staff-access";
import { accessDb } from "../../../../lib/staff-session";
import { createHall, createHallSchema } from "../../../../workflows/create-hall";

export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  await requirePermission(req, "platform.manage", { venueId: null, vendorId: null });
  const page = listPagination(req.query);
  const query = accessDb(req.scope)("hall_venue as v")
    .leftJoin("hall_venue_profile as p", "p.venue_id", "v.id")
    .whereNull("v.deleted_at");
  const total = Number((await query.clone().count({ count: "v.id" }).first())?.count || 0);
  const halls = await query.orderBy("v.name").orderBy("v.id").limit(page.limit).offset(page.offset)
    .select("v.id", "v.name", "v.active", "p.name_ar", "p.ordering_open");
  res.setHeader("Cache-Control", "no-store");
  res.json({ halls, pagination: { total, limit: page.limit, offset: page.offset } });
}
export async function POST(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const data = createHallSchema.safeParse(req.body);
  if (!data.success) throw new MedusaError(MedusaError.Types.INVALID_DATA, "INVALID_HALL");
  const { result } = await createHall(req.scope).run({ throwOnError: true, input: {
    actorType: req.auth_context.actor_type, actorId: req.auth_context.actor_id,
    mfaVerified: !!req.auth_context.app_metadata?.hall_mfa, data: data.data,
  } });
  res.json(result);
}
