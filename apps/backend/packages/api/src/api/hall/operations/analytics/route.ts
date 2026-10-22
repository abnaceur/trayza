import { requireBillingFeature } from "../../../../lib/billing/access";
import { canAccess } from "../../../../modules/hall-access/policy";
import { accessDb } from "../../../../lib/staff-session";
import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { MedusaError } from "@medusajs/framework/utils";
import { requirePermission } from "../../../../lib/staff-access";
import { operationalAnalytics } from "../../../../lib/operational-analytics";
import { dubaiDay } from "../../../../lib/settlement-report";
export async function GET(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse<Awaited<ReturnType<typeof operationalAnalytics>>>,
) {
  const { venue_id, date, vendor_id } = req.query;
  if (
    typeof venue_id !== "string" ||
    typeof date !== "string" ||
    (vendor_id !== undefined && typeof vendor_id !== "string")
  )
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "REPORT_SCOPE_REQUIRED",
    );
  try {
    dubaiDay(date);
  } catch {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "INVALID_REPORT_DATE",
    );
  }
  const principal = await requirePermission(req, "settlement.read", {
    venueId: venue_id,
    vendorId: typeof vendor_id === "string" ? vendor_id : null,
  });
  if (typeof vendor_id === "string")
    await requireBillingFeature(accessDb(req.scope), vendor_id, "reporting");
  else if (
    !canAccess(principal, "platform.manage", { venueId: null, vendorId: null })
  ) {
    const db = accessDb(req.scope);
    const vendors = await db("hall_vendor")
      .where({ venue_id, active: true })
      .whereNull("deleted_at")
      .select("id");
    for (const vendor of vendors)
      await requireBillingFeature(db, vendor.id, "reporting");
  }
  res.setHeader("Cache-Control", "no-store");
  res.json(
    await operationalAnalytics(
      req.scope,
      venue_id,
      date,
      vendor_id as string | undefined,
    ),
  );
}
