import { createHmac, randomUUID } from "node:crypto";
import type {
  AuthenticatedMedusaRequest,
  MedusaRequest,
  MedusaResponse,
  MedusaNextFunction,
} from "@medusajs/framework/http";
import { authenticate } from "@medusajs/framework/http";
import type { MedusaContainer } from "@medusajs/framework/types";
import {
  ContainerRegistrationKeys,
  Modules,
  MedusaError,
} from "@medusajs/framework/utils";
import type { Knex } from "knex";

export const accessDb = (container: MedusaContainer) =>
  container.resolve<Knex>(ContainerRegistrationKeys.PG_CONNECTION);
export const unauthenticated = () =>
  new MedusaError(MedusaError.Types.UNAUTHORIZED, "STAFF_SESSION_REQUIRED");
export async function credentialStamp(
  container: MedusaContainer,
  identityId: string,
) {
  const providers = await container
    .resolve(Modules.AUTH)
    .listProviderIdentities({
      auth_identity_id: identityId,
      provider: "emailpass",
    });
  const password = providers[0]?.provider_metadata?.password;
  if (typeof password !== "string") throw unauthenticated();
  const config = container.resolve(ContainerRegistrationKeys.CONFIG_MODULE);
  return createHmac("sha256", String(config.projectConfig.http.jwtSecret))
    .update(password)
    .digest("hex");
}
export async function createStaffSession(
  container: MedusaContainer,
  identityId: string,
  actorType: string,
  actorId: string,
  stamp: string,
) {
  const id = `hs_${randomUUID()}`;
  await accessDb(container)("hall_session").insert({
    id,
    auth_identity_id: identityId,
    actor_type: actorType,
    actor_id: actorId,
    credential_stamp: stamp,
    expires_at: new Date(Date.now() + 30 * 60_000),
  });
  return id;
}
export async function assertStaffSession(req: AuthenticatedMedusaRequest) {
  const c = req.auth_context;
  const sid = c?.app_metadata?.hall_session;
  if (
    !c ||
    !["user", "member"].includes(c.actor_type) ||
    typeof sid !== "string"
  )
    throw unauthenticated();
  const session = await accessDb(req.scope)("hall_session")
    .where({
      id: sid,
      auth_identity_id: c.auth_identity_id,
      actor_type: c.actor_type,
    })
    .whereNull("revoked_at")
    .whereNull("deleted_at")
    .first();
  if (
    !session ||
    new Date(session.expires_at).getTime() <= Date.now() ||
    (c.actor_id && session.actor_id !== c.actor_id)
  )
    throw unauthenticated();
  if (
    session.credential_stamp !==
    (await credentialStamp(req.scope, c.auth_identity_id))
  )
    throw unauthenticated();
  const identity = await req.scope
    .resolve(Modules.AUTH)
    .retrieveAuthIdentity(c.auth_identity_id);
  if (
    (identity.app_metadata?.[`${c.actor_type}_id`] || "") !== session.actor_id
  )
    throw unauthenticated();
  return session;
}
export function requireStaffSession(
  request: MedusaRequest,
  res: MedusaResponse,
  next: MedusaNextFunction,
) {
  const req = request as AuthenticatedMedusaRequest;
  const run = () => {
    void assertStaffSession(req).then(() => next(), next);
  };
  if (req.auth_context) return run();
  return authenticate(["user", "member"], ["session", "bearer"], {
    allowUnregistered: true,
  })(req, res, (error) => (error ? next(error) : run()));
}
