import { listPagination } from "../../../../lib/list-pagination";
import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { z } from "@medusajs/framework/zod";
import { requirePermission } from "../../../../lib/staff-access";
import { accessDb } from "../../../../lib/staff-session";
import { changeStaffAssignment } from "../../../../workflows/staff-assignments";
import {
  ContainerRegistrationKeys,
  MedusaError,
} from "@medusajs/framework/utils";
const id = z.string().min(1).max(100);
export const grantSchema = z
  .object({
    actor_type: z.enum(["user", "member"]),
    actor_id: id,
    role: z.enum([
      "platform_admin",
      "venue_admin",
      "vendor_admin",
      "kitchen_operator",
      "floor_runner",
      "support_auditor",
    ]),
    venue_id: id.nullable(),
    vendor_id: id.nullable(),
    expires_at: z.string().datetime().nullable(),
    reason: z.string().trim().min(3).max(500),
  })
  .strict();
export async function GET(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const parsed = z
    .object({ venue_id: id.optional(), vendor_id: id.optional() })
    .extend({ limit: z.string().optional(), offset: z.string().optional() })
    .strict()
    .safeParse(req.query);
  if (!parsed.success)
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "INVALID_SCOPE");
  const scope = {
    venueId: parsed.data.venue_id || null,
    vendorId: parsed.data.vendor_id || null,
  };
  await requirePermission(req, "staff.manage", scope);
  const page = listPagination(req.query);
  const queryRows = accessDb(req.scope)("hall_assignment")
    .where({ venue_id: scope.venueId })
    .whereNull("deleted_at")
    .modify((q) => {
      if (scope.vendorId) q.where({ vendor_id: scope.vendorId });
    })
    ;
  const total = Number((await queryRows.clone().count({ count: "id" }).first())?.count || 0);
  const rows: any[] = await queryRows.orderBy("created_at", "desc").orderBy("id").limit(page.limit).offset(page.offset);
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY);
  for (const actorType of ["user", "member"]) {
    const ids = rows
      .filter((row) => row.actor_type === actorType)
      .map((row) => row.actor_id);
    if (!ids.length) continue;
    const { data: actors } = await query.graph(
      { entity: actorType, fields: ["id", "email"], filters: { id: ids } },
      { cache: { enable: false } },
    );
    for (const row of rows.filter((row) => row.actor_type === actorType))
      row.email = actors.find((a) => a.id === row.actor_id)?.email;
  }
  res.setHeader("Cache-Control", "no-store");
  res.json({ assignments: rows, pagination: { total, limit: page.limit, offset: page.offset } });
}
export async function POST(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const parsed = grantSchema.safeParse(req.body);
  if (!parsed.success)
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "INVALID_ASSIGNMENT");
  const { reason, ...target } = parsed.data;
  const { result } = await changeStaffAssignment(req.scope).run({
    input: {
      actorType: req.auth_context.actor_type,
      actorId: req.auth_context.actor_id,
      mfaVerified: !!req.auth_context.app_metadata?.hall_mfa,
      action: "grant",
      reason,
      target,
    },
  });
  res.status(201).json({ assignment: result });
}
