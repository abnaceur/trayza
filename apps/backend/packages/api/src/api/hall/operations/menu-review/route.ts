import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { MedusaError } from "@medusajs/framework/utils";
import { accessDb } from "../../../../lib/staff-session";
import { requirePermission } from "../../../../lib/staff-access";
import { canAccess } from "../../../../modules/hall-access/policy";
import { menuId } from "../../../../lib/menu-schema";
import { menuReviewSnapshot, reviewChecks, menuApprovalRequired } from "../../../../lib/menu-review";
import { reviewMenu, reviewMenuSchema } from "../../../../workflows/review-menu";
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const venue = menuId.safeParse(req.query.venue_id), vendor = menuId.safeParse(req.query.vendor_id);
  if (!venue.success || !vendor.success) throw new MedusaError(MedusaError.Types.INVALID_DATA, "VENDOR_REQUIRED");
  const principal = await requirePermission(req, "menu.read", { venueId: venue.data, vendorId: vendor.data });
  const db = accessDb(req.scope);
  if (!(await db("hall_vendor").where({ id: vendor.data, venue_id: venue.data }).whereNull("deleted_at").first())) throw new MedusaError(MedusaError.Types.NOT_FOUND, "VENDOR_NOT_FOUND");
  const review = await db("hall_menu_review").where({ vendor_id: vendor.data }).whereNull("deleted_at").first();
  res.setHeader("Cache-Control", "no-store");
  res.json({ review: review || { status: "draft", version: 0, checklist: {}, evidence_reference: "", review_note: "" },
    snapshot: await menuReviewSnapshot(db, vendor.data), checks: reviewChecks, required_for_ordering: menuApprovalRequired(),
    can_review: canAccess(principal, "venue.manage", { venueId: venue.data, vendorId: null }),
  });
}
export async function POST(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const data = reviewMenuSchema.safeParse(req.body);
  if (!data.success) throw new MedusaError(MedusaError.Types.INVALID_DATA, "INVALID_REVIEW");
  const { result } = await reviewMenu(req.scope).run({ throwOnError: true, input: {
    actorType: req.auth_context.actor_type, actorId: req.auth_context.actor_id,
    mfaVerified: !!req.auth_context.app_metadata?.hall_mfa, data: data.data,
  } });
  res.json(result);
}
