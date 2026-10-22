import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { billingCatalog } from "../../../../lib/billing/reads";
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  res.setHeader("Cache-Control", "no-store");
  res.json(await billingCatalog(req.scope));
}
