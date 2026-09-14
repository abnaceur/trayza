import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { z } from "@medusajs/framework/zod";
import { MedusaError } from "@medusajs/framework/utils";
import { changeStaffAssignment } from "../../../../../../workflows/staff-assignments";
export async function POST(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const body = z
    .object({
      reason: z.string().trim().min(3).max(500),
      version: z.number().int().positive(),
    })
    .strict()
    .safeParse(req.body);
  if (!body.success)
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "INVALID_REVOCATION");
  const { result } = await changeStaffAssignment(req.scope).run({
    input: {
      actorType: req.auth_context.actor_type,
      actorId: req.auth_context.actor_id,
      mfaVerified: !!req.auth_context.app_metadata?.hall_mfa,
      action: "revoke",
      reason: body.data.reason,
      target: { id: req.params.id, version: body.data.version },
    },
  });
  res.json({ assignment: result });
}
