import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { z } from "@medusajs/framework/zod";
import { MedusaError } from "@medusajs/framework/utils";
import { cancelStaffInvitation } from "../../../../../../workflows/staff-invitation-cancel";
export async function POST(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const parsed = z
    .object({ reason: z.string().trim().min(3).max(500) })
    .strict()
    .safeParse(req.body);
  if (!parsed.success)
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "REASON_REQUIRED");
  const { result } = await cancelStaffInvitation(req.scope).run({
    input: {
      id: req.params.id,
      reason: parsed.data.reason,
      actorId: req.auth_context.actor_id,
      actorType: req.auth_context.actor_type,
      mfaVerified: !!req.auth_context.app_metadata?.hall_mfa,
    },
  });
  res.json(result);
}
