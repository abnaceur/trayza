import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { subscriptionQuote } from "../../../../lib/billing/quote";

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const { quote } = await subscriptionQuote(req.scope, req.body);
  res.setHeader("Cache-Control", "no-store");
  res.json(quote);
}
