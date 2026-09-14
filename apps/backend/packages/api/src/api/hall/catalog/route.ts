import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { accessDb } from "../../../lib/staff-session";

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const halls = await accessDb(req.scope)("hall_venue as v")
    .join("hall_venue_profile as p", "p.venue_id", "v.id")
    .where("v.active", true).whereNull("v.deleted_at").whereNull("p.deleted_at")
    .orderBy("v.name")
    .select("v.id", "v.name", "p.name_ar", "p.ordering_open", "p.accent_color");
  res.setHeader("Cache-Control", "no-store");
  res.json({ halls });
}
