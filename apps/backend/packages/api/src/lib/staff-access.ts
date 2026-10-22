import type {
  AuthenticatedMedusaRequest,
  MedusaRequest,
  MedusaResponse,
  MedusaNextFunction,
} from "@medusajs/framework/http";
import {
  ContainerRegistrationKeys,
  MedusaError,
} from "@medusajs/framework/utils";
import type { MedusaContainer } from "@medusajs/framework/types";
import { accessDb } from "./staff-session";
import { requireBillingFeature } from "./billing/access";
import {
  canAccess,
  type Assignment,
  type Principal,
  type Permission,
  type ResourceScope,
} from "../modules/hall-access/policy";

export const forbidden = () =>
  new MedusaError(MedusaError.Types.FORBIDDEN, "STAFF_PERMISSION_REQUIRED");
export const assignment = (row: any): Assignment => ({
  role: row.role,
  venueId: row.venue_id,
  vendorId: row.vendor_id,
  expiresAt: row.expires_at ? new Date(row.expires_at).getTime() : null,
});
export async function loadPrincipal(
  container: MedusaContainer,
  actorType: string,
  actorId: string,
  mfaVerified: boolean,
): Promise<Principal> {
  const db = accessDb(container);
  const rows = await db("hall_assignment")
    .where({ actor_type: actorType, actor_id: actorId })
    .whereNull("revoked_at")
    .whereNull("deleted_at");
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const {
    data: [actor],
  } = await query.graph(
    {
      entity: actorType,
      fields: actorType === "member" ? ["id", "is_active"] : ["id"],
      filters: { id: actorId },
    },
    { cache: { enable: false } },
  );
  const valid: Assignment[] = [];
  for (const row of rows) {
    if (row.venue_id) {
      const venue = await db("hall_venue")
        .where({ id: row.venue_id, active: true })
        .whereNull("deleted_at")
        .first();
      if (!venue) continue;
    }
    if (row.vendor_id) {
      const vendor = await db("hall_vendor")
        .where({ id: row.vendor_id, venue_id: row.venue_id, active: true })
        .whereNull("deleted_at")
        .first();
      if (!vendor) continue;
      const {
        data: [seller],
      } = await query.graph(
        {
          entity: "seller",
          fields: ["id", "status"],
          filters: { id: vendor.seller_id },
        },
        { cache: { enable: false } },
      );
      if (seller?.status !== "open") continue;
    }
    valid.push(assignment(row));
  }
  return {
    id: actorId,
    active: !!actor && actor.is_active !== false,
    mfaVerified,
    assignments: valid,
  };
}
export function requestPrincipal(req: AuthenticatedMedusaRequest) {
  const c = req.auth_context;
  return loadPrincipal(
    req.scope,
    c.actor_type,
    c.actor_id,
    !!c.app_metadata?.hall_mfa,
  );
}
export async function requirePermission(
  req: AuthenticatedMedusaRequest,
  permission: Permission,
  scope: ResourceScope,
) {
  const principal = await requestPrincipal(req);
  if (!canAccess(principal, permission, scope)) throw forbidden();
  return principal;
}
/** Native commerce roles are an additional gate; hall staff cannot use a broad
 * native role to escape their assigned operational duties. */
export function restrictNativeStaff(
  request: MedusaRequest,
  _res: MedusaResponse,
  next: MedusaNextFunction,
) {
  const req = request as AuthenticatedMedusaRequest;
  void (async () => {
    const c = req.auth_context;
    if (!c?.actor_id || !["user", "member"].includes(c.actor_type))
      return next();
    // Let native authentication and seller-membership checks resolve the signed-in
    // profile before the panel chooses a store or offers MFA enrollment. These
    // exact read routes do not grant access to commerce or staff administration.
    const path = req.originalUrl.split("?")[0].replace(/\/$/, "");
    // The native selector validates membership before recording the active store.
    if (c.actor_type === "member" && req.method === "POST" && path === "/vendor/sellers/select")
      return next();
    if (
      ["GET", "HEAD"].includes(req.method) &&
      ((c.actor_type === "user" && path === "/admin/users/me") ||
        (c.actor_type === "member" &&
          ["/vendor/members/me", "/vendor/stores", "/vendor/sellers"].includes(path)))
    )
      return next();
    const db = accessDb(req.scope);
    const managed = await db("hall_assignment")
      .where({ actor_type: c.actor_type, actor_id: c.actor_id })
      .first();
    // Legacy native principals retain their explicit native RBAC. No native role
    // is created when provisioning a hall employee through the staff workflows.
    if (!managed) {
      if (process.env.NODE_ENV === "production") throw forbidden();
      return next();
    }
    const p = await requestPrincipal(req);
    if (req.originalUrl.startsWith("/admin/")) {
      // Match requireStaffMfa's development policy for native panels only.
      // Hall operations continue to require verified MFA for platform admins.
      const localPanel = process.env.NODE_ENV === "development" &&
        process.env.HALL_ENFORCE_ADMIN_MFA !== "true" &&
        /^postgres(?:ql)?:\/\/[^/]+@(localhost|127\.0\.0\.1):25432\//.test(process.env.DATABASE_URL || "");
      if (!canAccess(localPanel ? { ...p, mfaVerified: true } : p, "platform.manage", { venueId: null, vendorId: null }))
        throw forbidden();
    } else {
      if (
        !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
        !/^\/vendor\/(products|offers|product-attributes|product-changes)(?:\/|\?|$)/.test(
          req.originalUrl,
        )
      )
        throw forbidden();
      const seller = req.headers["x-seller-id"] || req.session?.seller_id;
      if (typeof seller !== "string") throw forbidden();
      const vendor = await db("hall_vendor")
        .where({ seller_id: seller })
        .whereNull("deleted_at")
        .first();
      if (
        !vendor ||
        !canAccess(p, "menu.manage", {
          venueId: vendor.venue_id,
          vendorId: vendor.id,
        })
      )
        throw forbidden();
      if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) await requireBillingFeature(db, vendor.id, "menu");
    }
    next();
  })().catch(next);
}
