import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { billingMode } from "../../../../../lib/billing/schema";
import { billingInvalid } from "../../../../../lib/billing/stripe";
import { receiveBillingEvent } from "../../../../../workflows/billing-events";
export async function POST(
  req: MedusaRequest,
  res: MedusaResponse<{ received: boolean }>,
) {
  const mode = billingMode.safeParse(req.params.mode),
    raw = (req as any).rawBody,
    signature = req.headers["stripe-signature"];
  if (!mode.success || !raw || typeof signature !== "string")
    throw billingInvalid("BILLING_WEBHOOK_INVALID");
  const { result } = await receiveBillingEvent(req.scope).run({
    throwOnError: true,
    input: {
      mode: mode.data,
      raw: Buffer.isBuffer(raw) ? raw.toString("utf8") : String(raw),
      signature,
    },
  });
  res.json(result);
}
