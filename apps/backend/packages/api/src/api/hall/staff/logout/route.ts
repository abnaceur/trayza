import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { logoutStaff } from "../../../../workflows/staff-logout";
export async function POST(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const { result } = await logoutStaff(req.scope).run({
    input: {
      sessionId: String(req.auth_context.app_metadata?.hall_session),
      identityId: req.auth_context.auth_identity_id,
      actorId: req.auth_context.actor_id || req.auth_context.auth_identity_id,
      all: (req.body as any)?.all === true,
    },
  });
  res.json(result);
}
