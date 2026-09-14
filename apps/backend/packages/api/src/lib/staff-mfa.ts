import { createHmac } from "node:crypto";
import { authenticate } from "@medusajs/framework/http";
import type {
  AuthenticatedMedusaRequest,
  MedusaRequest,
  MedusaResponse,
  MedusaNextFunction,
} from "@medusajs/framework/http";
import {
  ContainerRegistrationKeys,
  Modules,
  MedusaError,
  generateJwtToken,
} from "@medusajs/framework/utils";
import type { MedusaContainer } from "@medusajs/framework/types";
import type { Knex } from "knex";

import { assertStaffSession } from "./staff-session";

type Proof = { identity_id: string; factor_id: string; verified_at: number };
const denied = (message: string) =>
  new MedusaError(MedusaError.Types.UNAUTHORIZED, message);
const staff = (actorType: string) => ["user", "member"].includes(actorType);
export function requireStaffMfa(
  request: MedusaRequest,
  res: MedusaResponse,
  next: MedusaNextFunction,
) {
  const req = request as AuthenticatedMedusaRequest;
  const run = () => {
    void checkStaffMfa(req, next).catch(next);
  };
  if (req.auth_context) return run();
  return authenticate(["user", "member"], ["session", "bearer"], {
    allowUnregistered: true,
    allowUnauthenticated: true,
  })(req, res, (error) => (error ? next(error) : run()));
}
async function checkStaffMfa(
  req: AuthenticatedMedusaRequest,
  next: MedusaNextFunction,
) {
  const context = req.auth_context;
  if (!context || !staff(context.actor_type)) return next();
  await assertStaffSession(req);
  const factors = await req.scope.resolve(Modules.AUTH).listAuthMfa({
    auth_identity_id: context.auth_identity_id,
    status: "enabled",
  });
  const proof = context.app_metadata?.hall_mfa as Proof | undefined;
  if (!factors.length && proof) return next(denied("MFA_FACTOR_CHANGED"));
  if (factors.length) {
    const factor = factors.find((f) => f.id === proof?.factor_id);
    const updatedAt = new Date(
      (factor as { updated_at?: string | Date } | undefined)?.updated_at || "",
    ).getTime();
    if (
      !context.actor_id ||
      !factor ||
      proof?.identity_id !== context.auth_identity_id ||
      !Number.isFinite(proof.verified_at) ||
      !Number.isFinite(updatedAt) ||
      proof.verified_at < updatedAt ||
      proof.verified_at > Date.now() + 30000
    )
      return next(denied("MFA_CHALLENGE_REQUIRED"));
  } else if (
    context.actor_type === "user" &&
    (process.env.NODE_ENV === "production" ||
      process.env.HALL_ENFORCE_ADMIN_MFA === "true") &&
    req.originalUrl.split("?")[0].startsWith("/admin/")
  ) {
    return next(denied("MFA_ENROLLMENT_REQUIRED"));
  }
  return next();
}
export function requireMfaManagementSession(
  request: MedusaRequest,
  res: MedusaResponse,
  next: MedusaNextFunction,
) {
  const req = request as AuthenticatedMedusaRequest;
  const run = () => {
    if (!req.auth_context?.actor_id)
      return next(denied("FULL_AUTHENTICATION_REQUIRED"));
    void checkStaffMfa(req, next).catch(next);
  };
  if (req.auth_context) return run();
  return authenticate(["user", "member"], ["session", "bearer"])(
    req,
    res,
    (error) => (error ? next(error) : run()),
  );
}
export function issueStaffToken(
  container: MedusaContainer,
  identity: { id: string; app_metadata?: Record<string, unknown> | null },
  actorType: string,
  authProvider: string,
  proof?: Proof,
  sessionId?: string,
) {
  if (!sessionId) throw denied("STAFF_SESSION_REQUIRED");
  const actorId = identity.app_metadata?.[`${actorType}_id`];
  if (!staff(actorType) || typeof actorId !== "string" || !actorId)
    throw denied("STAFF_IDENTITY_REQUIRED");
  const { http } = container.resolve(
    ContainerRegistrationKeys.CONFIG_MODULE,
  ).projectConfig;
  // Never copy an MFA proof from database metadata or submitted JSON.
  const {
    hall_mfa: discarded,
    hall_session: oldSession,
    ...metadata
  } = identity.app_metadata || {};
  return generateJwtToken(
    {
      actor_id: actorId,
      actor_type: actorType,
      auth_identity_id: identity.id,
      auth_provider: authProvider,
      app_metadata: {
        ...metadata,
        hall_session: sessionId,
        ...(proof ? { hall_mfa: proof } : {}),
      },
      user_metadata: {},
    },
    { secret: http.jwtSecret, expiresIn: "30m", jwtOptions: http.jwtOptions },
  );
}
export async function verifyStaffChallenge(
  req: AuthenticatedMedusaRequest<{ method: string; code: string }>,
) {
  const context = req.auth_context;
  if (!context || !staff(context.actor_type))
    throw denied("STAFF_IDENTITY_REQUIRED");
  await assertStaffSession(req);
  const auth = req.scope.resolve(Modules.AUTH);
  const pg = req.scope.resolve<Knex>(ContainerRegistrationKeys.PG_CONNECTION);
  // Medusa 2.18 keeps challenges in cache. Serialize challenge consumption across
  // API processes; the version-pinned reader checks ownership before consumption.
  return pg.transaction(async (trx) => {
    await trx.raw("select pg_advisory_xact_lock(hashtextextended(?, 0))", [
      `hall-mfa:${context.auth_identity_id}`,
    ]);
    const reader = auth as unknown as {
      retrieveMfaChallenge_(
        id: string,
      ): Promise<{ auth_identity_id: string; auth_provider: string | null }>;
    };
    const pending = await reader.retrieveMfaChallenge_(req.params.id);
    if (
      pending.auth_identity_id !== context.auth_identity_id ||
      pending.auth_provider !== context.auth_provider
    )
      throw denied("MFA_CHALLENGE_MISMATCH");
    const replayKey =
      req.validatedBody.method === "totp"
        ? createHmac(
            "sha256",
            String(
              req.scope.resolve(ContainerRegistrationKeys.CONFIG_MODULE)
                .projectConfig.http.jwtSecret,
            ),
          )
            .update(`${context.auth_identity_id}:${req.validatedBody.code}`)
            .digest("hex")
        : null;
    if (
      replayKey &&
      (await trx("hall_mfa_use")
        .where({ id: replayKey })
        .where("expires_at", ">", new Date())
        .first())
    )
      throw denied("MFA_CODE_ALREADY_USED_WAIT_NEXT");
    const verified = await auth.verifyAuthMfaChallenge({
      id: req.params.id,
      method: req.validatedBody.method,
      code: req.validatedBody.code,
    });
    const factors = await auth.listAuthMfa({
      auth_identity_id: verified.auth_identity_id!,
      status: "enabled",
    });
    if (!factors[0]) throw denied("MFA_FACTOR_REQUIRED");
    if (replayKey)
      await trx("hall_mfa_use")
        .insert({ id: replayKey, expires_at: new Date(Date.now() + 90_000) })
        .onConflict("id")
        .merge();
    const identity = await auth.retrieveAuthIdentity(context.auth_identity_id);
    return issueStaffToken(
      req.scope,
      identity,
      context.actor_type,
      context.auth_provider!,
      {
        identity_id: identity.id,
        factor_id: factors[0].id,
        verified_at: Date.now(),
      },
      String(context.app_metadata?.hall_session),
    );
  });
}
