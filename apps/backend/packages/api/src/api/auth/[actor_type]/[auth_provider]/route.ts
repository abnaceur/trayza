import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import {
  ContainerRegistrationKeys,
  Modules,
  generateJwtToken,
  MedusaError,
} from "@medusajs/framework/utils";
import { generateJwtTokenWithChecks } from "@medusajs/medusa/api/auth/utils/generate-jwt-token";
import {
  credentialStamp,
  createStaffSession,
  unauthenticated,
} from "../../../../lib/staff-session";
import { verify } from "jsonwebtoken";

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const { actor_type, auth_provider } = req.params;
  if (!["user", "member"].includes(actor_type) || auth_provider !== "emailpass")
    throw unauthenticated();
  const body = req.body as { email?: unknown; password?: unknown };
  if (
    typeof body?.email !== "string" ||
    typeof body.password !== "string" ||
    body.email.length > 254 ||
    body.password.length > 1024
  )
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "INVALID_LOGIN");
  const email = body.email.trim().toLowerCase();
  const auth = req.scope.resolve(Modules.AUTH);
  const [provider] = await auth.listProviderIdentities({
    provider: "emailpass",
    entity_id: email,
  });
  const before = provider?.auth_identity_id
    ? await credentialStamp(req.scope, provider.auth_identity_id)
    : null;
  const result = await auth.authenticate(auth_provider, {
    body: { email, password: body.password },
    url: req.url,
    protocol: req.protocol,
  });
  if (!result.success || !result.authIdentity) throw unauthenticated();
  const stamp = await credentialStamp(req.scope, result.authIdentity.id);
  if (!before || stamp !== before) throw unauthenticated();
  // Preserve native verification/MFA requirements. Add a revocable server session
  // only to a token that the native checks have already issued.
  const output = await generateJwtTokenWithChecks(req.scope, {
    authIdentity: result.authIdentity,
    mfaChallenge: result.mfaChallenge,
    actorType: actor_type,
    authProvider: auth_provider,
  });
  const { http } = req.scope.resolve(
    ContainerRegistrationKeys.CONFIG_MODULE,
  ).projectConfig;
  const claims = verify(output.token, http.jwtSecret!) as Record<string, any>;
  const sid = await createStaffSession(
    req.scope,
    result.authIdentity.id,
    actor_type,
    String(result.authIdentity.app_metadata?.[`${actor_type}_id`] || ""),
    stamp,
  );
  const { iat, exp, ...payload } = claims;
  payload.app_metadata = { ...payload.app_metadata, hall_session: sid };
  delete payload.app_metadata.hall_mfa;
  res.setHeader("Cache-Control", "no-store");
  res.json({
    ...output,
    token: generateJwtToken(payload, {
      secret: http.jwtSecret!,
      expiresIn: "30m",
      jwtOptions: http.jwtOptions,
    }),
  });
}
export async function GET(_req: MedusaRequest, res: MedusaResponse) {
  res.status(405).json({ message: "USE_POST" });
}
