import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { MedusaError } from "@medusajs/framework/utils";
import { createVendorSchema } from "../../../../lib/operational-schema";
import { createHallVendor } from "../../../../workflows/create-hall-vendor";
export async function POST(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const d = createVendorSchema.safeParse(req.body);
  if (!d.success)
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "INVALID_VENDOR");
  const { result } = await createHallVendor(req.scope).run({
    throwOnError: true,
    input: {
      actorType: req.auth_context.actor_type,
      actorId: req.auth_context.actor_id,
      mfaVerified: !!req.auth_context.app_metadata?.hall_mfa,
      data: d.data,
    },
  });
  res.json(result);
}
