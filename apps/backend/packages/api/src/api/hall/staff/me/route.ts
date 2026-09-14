import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import {
  ContainerRegistrationKeys,
  Modules,
  MedusaError,
} from "@medusajs/framework/utils";
import { requestPrincipal } from "../../../../lib/staff-access";
export async function GET(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const { actor_id, actor_type, auth_identity_id } = req.auth_context;
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY);
  let profile: { email: string; first_name?: string | null } | undefined;
  if (actor_type === "user") {
    const {
      data: [user],
    } = await query.graph(
      {
        entity: "user",
        fields: ["id", "email", "first_name", "rbac_roles.id"],
        filters: { id: actor_id },
      },
      { cache: { enable: false } },
    );
    if (
      user &&
      (user.rbac_roles?.length ||
        (await requestPrincipal(req)).assignments.some(
          (a) => a.expiresAt === null || a.expiresAt > Date.now(),
        ))
    )
      profile = user;
  } else if (actor_type === "member") {
    const {
      data: [member],
    } = await query.graph(
      {
        entity: "member",
        fields: ["id", "email", "first_name", "is_active"],
        filters: { id: actor_id },
      },
      { cache: { enable: false } },
    );
    const { data: memberships } = await query.graph(
      {
        entity: "seller_member",
        fields: ["role_id", "seller.status"],
        filters: { member_id: actor_id },
      },
      { cache: { enable: false } },
    );
    if (
      member?.is_active &&
      memberships.some((m) => m.role_id && m.seller?.status === "open")
    )
      profile = member;
  }
  if (!profile)
    throw new MedusaError(
      MedusaError.Types.UNAUTHORIZED,
      "STAFF_ACCESS_REQUIRED",
    );
  const factors = await req.scope
    .resolve(Modules.AUTH)
    .listAuthMfa({ auth_identity_id, status: "enabled" });
  res.setHeader("Cache-Control", "no-store");
  res.json({
    user: { email: profile.email, first_name: profile.first_name },
    actor_type,
    mfa_enabled: factors.length > 0,
  });
}
