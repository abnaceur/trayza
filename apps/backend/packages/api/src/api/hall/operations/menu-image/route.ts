import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { MedusaError } from "@medusajs/framework/utils";
import {
  uploadSchema,
  uploadMenuImage,
} from "../../../../workflows/upload-menu-image";
export async function POST(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const parsed = uploadSchema.safeParse(req.body);
  if (!parsed.success)
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "IMAGE_INVALID");
  const { result } = await uploadMenuImage(req.scope).run({
    input: {
      actorId: req.auth_context.actor_id,
      actorType: req.auth_context.actor_type,
      mfaVerified: !!req.auth_context.app_metadata?.hall_mfa,
      data: parsed.data,
    },
  });
  res.status(201).json(result);
}
