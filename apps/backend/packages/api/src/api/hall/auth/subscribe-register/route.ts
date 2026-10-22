import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { registerSubscription } from "../../../../lib/billing/signup";
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  res.setHeader("Cache-Control", "no-store");
  res.status(201).json(await registerSubscription(req.scope, req.body));
}
