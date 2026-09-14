import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { Modules, MedusaError } from "@medusajs/framework/utils";
import { issueStaffToken } from "../../../../lib/staff-mfa";
export async function POST(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const context = req.auth_context;
  if (!context?.actor_id || !context.auth_provider)
    throw new MedusaError(
      MedusaError.Types.UNAUTHORIZED,
      "FULL_AUTHENTICATION_REQUIRED",
    );
  const identity = await req.scope
    .resolve(Modules.AUTH)
    .retrieveAuthIdentity(context.auth_identity_id);
  res.setHeader("Cache-Control", "no-store");
  res.json({
    token: issueStaffToken(
      req.scope,
      identity,
      context.actor_type,
      context.auth_provider,
      context.app_metadata?.hall_mfa as Parameters<typeof issueStaffToken>[4],
      String(context.app_metadata?.hall_session),
    ),
  });
}
