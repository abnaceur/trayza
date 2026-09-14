import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { MedusaError } from "@medusajs/framework/utils";
import { foodCatalog } from "../../../../lib/food-catalog";
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const token = (req.body as { token?: unknown })?.token;
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token))
    throw new MedusaError(MedusaError.Types.NOT_FOUND, "QR_UNAVAILABLE");
  res.setHeader("Cache-Control", "no-store");
  res.json(await foodCatalog(req.scope, token));
}
