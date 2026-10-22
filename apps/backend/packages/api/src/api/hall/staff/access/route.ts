import { locationFeatureMap } from "../../../../lib/billing/access";
import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { requestPrincipal } from "../../../../lib/staff-access";
import { accessDb } from "../../../../lib/staff-session";
import { canAccess } from "../../../../modules/hall-access/policy";
export async function GET(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const principal = await requestPrincipal(req);
  const db = accessDb(req.scope);
  const platform = canAccess(principal, "platform.manage", {
    venueId: null,
    vendorId: null,
  });
  const venues: {
    id: string;
    name: string;
    name_ar: string;
    timezone: string;
    currency: string;
    active: boolean;
  }[] = await db("hall_venue as h")
    .leftJoin("hall_venue_profile as p", "p.venue_id", "h.id")
    .select(
      "h.id",
      "h.name",
      "h.timezone",
      "h.currency",
      "h.active",
      "p.name_ar",
    )
    .modify((q) => {
      if (!platform) q.where("h.active", true);
    })
    .whereNull("h.deleted_at");
  const vendors = await db("hall_vendor as v")
    .leftJoin("hall_vendor_menu as m", "m.vendor_id", "v.id")
    .select(
      "v.id",
      "v.venue_id",
      "v.seller_id",
      "m.name as menu_name",
      "m.name_ar",
    )
    .where("v.active", true)
    .whereNull("v.deleted_at");
  const own = principal.assignments.filter(
    (a) => a.expiresAt === null || a.expiresAt > Date.now(),
  );
  const visibleVendors = vendors.filter(
    (v) =>
      platform ||
      own.some(
        (a) => a.venueId === v.venue_id && (!a.vendorId || a.vendorId === v.id),
      ),
  );
  if (visibleVendors.length) {
    const { data: sellers } = await req.scope
      .resolve(ContainerRegistrationKeys.QUERY)
      .graph(
        {
          entity: "seller",
          fields: ["id", "name"],
          filters: { id: visibleVendors.map((v) => v.seller_id) },
        },
        { cache: { enable: false } },
      );
    for (const vendor of visibleVendors)
      vendor.name =
        vendor.menu_name ||
        sellers.find((s) => s.id === vendor.seller_id)?.name ||
        vendor.id;
  }
  const features = await locationFeatureMap(
    db,
    visibleVendors.map((v) => v.id),
  );
  res.setHeader("Cache-Control", "no-store");
  res.json({
    actor_key: `${req.auth_context.actor_type}:${req.auth_context.actor_id}`,
    platform_verified: platform,
    assignments: own,
    venues: venues.filter(
      (v) => platform || own.some((a) => a.venueId === v.id),
    ),
    vendors: visibleVendors.map((v) => ({
      ...v,
      subscription_features: features.get(v.id) || [],
    })),
  });
}
