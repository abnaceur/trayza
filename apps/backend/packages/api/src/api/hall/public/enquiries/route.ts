import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import {
  enquirySchema,
  submitMarketingEnquiry,
} from "../../../../workflows/marketing-enquiry";
export async function POST(
  req: MedusaRequest,
  res: MedusaResponse<{ accepted: boolean }>,
) {
  res.setHeader("Cache-Control", "no-store");
  const parsed = enquirySchema.safeParse(req.body);
  if (!parsed.success || parsed.data.website) {
    res.status(400).json({ accepted: false });
    return;
  }
  const { result } = await submitMarketingEnquiry(req.scope).run({
    input: parsed.data,
    throwOnError: true,
  });
  if (!result.accepted) res.setHeader("Retry-After", "900");
  res.status(result.accepted ? 202 : 429).json(result);
}
