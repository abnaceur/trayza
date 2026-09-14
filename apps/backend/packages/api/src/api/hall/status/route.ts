import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { accessDb } from "../../../lib/staff-session";
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  try {
    await accessDb(req.scope).raw("select 1").timeout(2000);
    await req.scope.resolve("cache").get("hall:readiness");
    res.json({ status: "ready" });
  } catch {
    res.status(503).json({ status: "unavailable" });
  }
}
