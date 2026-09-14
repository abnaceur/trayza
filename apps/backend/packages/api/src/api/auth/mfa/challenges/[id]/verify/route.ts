import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { verifyStaffChallenge } from "../../../../../../lib/staff-mfa";
export async function POST(
  req: AuthenticatedMedusaRequest<{ method: string; code: string }>,
  res: MedusaResponse,
) {
  const token = await verifyStaffChallenge(req);
  res.setHeader("Cache-Control", "no-store");
  res.json({ token });
}
