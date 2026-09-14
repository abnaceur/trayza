import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { MedusaError } from "@medusajs/framework/utils";
import { menuId } from "../../../../lib/menu-schema";
import { publicFoodCatalog } from "../../../../lib/food-catalog";

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const venue = menuId.safeParse(req.params.venue_id);
  if (!venue.success)
    throw new MedusaError(MedusaError.Types.NOT_FOUND, "VENUE_UNAVAILABLE");
  res.setHeader("Cache-Control", "no-store");
  const vendor = req.query.vendor_id === undefined ? undefined : menuId.safeParse(req.query.vendor_id);
  if (vendor && !vendor.success)
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "INVALID_VENDOR_ID");
  if (req.query.summary !== undefined && req.query.summary !== "true")
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "INVALID_SUMMARY");
  res.json(await publicFoodCatalog(req.scope, venue.data, {
    vendorId: vendor?.data,
    summary: req.query.summary === "true",
  }));
}
