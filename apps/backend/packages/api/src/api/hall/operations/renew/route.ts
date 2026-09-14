import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import {
  ContainerRegistrationKeys,
  generateJwtToken,
} from "@medusajs/framework/utils";
import { verify } from "jsonwebtoken";
import {
  assertStaffSession,
  unauthenticated,
} from "../../../../lib/staff-session";
import { renewOperationalSession } from "../../../../workflows/renew-operational-session";
export async function POST(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const session = await assertStaffSession(req),
    { http } = req.scope.resolve(
      ContainerRegistrationKeys.CONFIG_MODULE,
    ).projectConfig,
    auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) throw unauthenticated();
  const claims = verify(auth.slice(7), http.jwtSecret!) as Record<string, any>;
  const { result } = await renewOperationalSession(req.scope).run({
    throwOnError: true,
    input: {
      session_id: session.id,
      actorType: req.auth_context.actor_type,
      actorId: req.auth_context.actor_id,
      mfaVerified: !!req.auth_context.app_metadata?.hall_mfa,
    },
  });
  const { iat, exp, ...payload } = claims;
  res.setHeader("Cache-Control", "no-store");
  res.json({
    token: generateJwtToken(payload, {
      secret: http.jwtSecret!,
      expiresIn: Math.max(
        1,
        Math.floor((Date.parse(result.expires_at) - Date.now()) / 1000),
      ),
      jwtOptions: http.jwtOptions,
    }),
    expires_at: result.expires_at,
  });
}
