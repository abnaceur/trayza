import { listPagination } from "../../../../lib/list-pagination";
import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { MedusaError } from "@medusajs/framework/utils";
import { z } from "@medusajs/framework/zod";
import { grantSchema } from "../assignments/route";
import { issueStaffLink } from "../../../../workflows/staff-tokens";
import { requirePermission } from "../../../../lib/staff-access";
import { accessDb } from "../../../../lib/staff-session";
const schema = grantSchema.omit({ actor_id: true, actor_type: true }).extend({
  email: z
    .string()
    .email()
    .max(254)
    .transform((s) => s.toLowerCase()),
});
export async function POST(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success)
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "INVALID_INVITATION");
  const { result } = await issueStaffLink(req.scope).run({
    input: {
      ...parsed.data,
      kind: "invite",
      identityId: req.auth_context.auth_identity_id,
      actorId: req.auth_context.actor_id,
      actorType: req.auth_context.actor_type,
      mfaVerified: !!req.auth_context.app_metadata?.hall_mfa,
    },
  });
  res.status(201).json(result);
}
export async function GET(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const parsed = z
    .object({
      venue_id: z.string().max(100).optional(),
      vendor_id: z.string().max(100).optional(),
    })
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
  const queryRows = accessDb(req.scope)("hall_access_token as t")
    .leftJoin("hall_access_mail as m", "m.token_id", "t.id")
    .where({ "t.kind": "invite", "t.venue_id": scope.venueId })
    .modify((q) => {
      if (scope.vendorId) q.where({ "t.vendor_id": scope.vendorId });
    })
    .select(
      "t.id",
      "t.email",
      "t.role",
      "t.venue_id",
      "t.vendor_id",
      "t.expires_at",
      "t.used_at",
      "m.status as delivery",
      "m.last_error",
    )
    ;
  const total = Number((await queryRows.clone().clearSelect().count({ count: "t.id" }).first())?.count || 0);
  const rows = await queryRows
    .orderBy("t.created_at", "desc")
    .orderBy("t.id").limit(page.limit).offset(page.offset);
  res.setHeader("Cache-Control", "no-store");
  res.json({ invitations: rows, pagination: { total, limit: page.limit, offset: page.offset } });
}
