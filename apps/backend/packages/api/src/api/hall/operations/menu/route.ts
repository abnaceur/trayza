import { locationFeatures } from "../../../../lib/billing/access";
import { listPagination, searchPattern } from "../../../../lib/list-pagination";
import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { MedusaError } from "@medusajs/framework/utils";
import { requirePermission } from "../../../../lib/staff-access";
import { accessDb } from "../../../../lib/staff-session";
import {
  menuId,
  menuCommandSchema,
  type MenuCommand,
} from "../../../../lib/menu-schema";
import { manageMenu } from "../../../../workflows/menu-management";
export async function GET(
  req: AuthenticatedMedusaRequest<{ venue_id: string; vendor_id: string }>,
  res: MedusaResponse,
) {
  const venue = menuId.safeParse(req.query.venue_id),
    vendor = menuId.safeParse(req.query.vendor_id);
  if (!venue.success || !vendor.success)
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "VENDOR_REQUIRED");
  await requirePermission(req, "kitchen.read", {
    venueId: venue.data,
    vendorId: vendor.data,
  });
  const db = accessDb(req.scope),
    scope = { vendor_id: vendor.data };
  if (
    !(await db("hall_vendor")
      .where({ id: vendor.data, venue_id: venue.data, active: true })
      .whereNull("deleted_at")
      .first())
  )
    throw new MedusaError(MedusaError.Types.NOT_FOUND, "VENDOR_NOT_FOUND");
  const pagination = listPagination(req.query);
  const itemQuery = db("hall_food_item").where(scope).whereNull("deleted_at");
  if (pagination.q) itemQuery.where(b => b.whereILike("name", searchPattern(pagination.q)).orWhereILike("name_ar", searchPattern(pagination.q)));
  if (typeof req.query.category_id === "string" && req.query.category_id) itemQuery.where("category_id", req.query.category_id);
  const total = Number((await itemQuery.clone().count({ count: "id" }).first())?.count || 0);
  const [profile, categories, items, assets, imports] = await Promise.all([
    db("hall_vendor_menu").where(scope).first(),
    db("hall_food_category")
      .where(scope)
      .whereNull("deleted_at")
      .orderBy("position"),
    itemQuery.orderBy("position").orderBy("id").limit(pagination.limit).offset(pagination.offset),
    db("hall_food_asset")
      .where(scope)
      .whereNull("deleted_at")
      .select("id", "storage_key", "width", "height"),
    db("hall_menu_import").where(scope).whereNull("deleted_at").orderBy("name"),
  ]);
  res.setHeader("Cache-Control", "no-store");
  const taxPolicy = await db("hall_venue_profile")
    .where({ venue_id: venue.data })
    .first();
  res.json({
    subscription_features: await locationFeatures(db, vendor.data),
    imports,
    pagination: { total, limit: pagination.limit, offset: pagination.offset },
    tax_policy: {
      allowed_vat_bps: taxPolicy?.allowed_vat_bps || [0, 500],
      price_tax_mode: taxPolicy?.price_tax_mode || "either",
    },
    profile,
    categories,
    items,
    assets: assets.map((a) => ({ ...a, url: `/api/media/${a.storage_key}` })),
  });
}
export async function POST(
  req: AuthenticatedMedusaRequest<MenuCommand>,
  res: MedusaResponse,
) {
  const parsed = menuCommandSchema.safeParse(req.body);
  if (!parsed.success)
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "INVALID_MENU_COMMAND",
    );
  const { result } = await manageMenu(req.scope).run({
    input: {
      actorType: req.auth_context.actor_type,
      actorId: req.auth_context.actor_id,
      mfaVerified: !!req.auth_context.app_metadata?.hall_mfa,
      data: parsed.data,
    },
  });
  res.json(result);
}
