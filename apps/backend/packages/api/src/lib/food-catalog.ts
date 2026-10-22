import type { MedusaContainer } from "@medusajs/framework/types";
import type { Knex } from "knex";
import { accessDb } from "./staff-session";
import { qrContext } from "./qr-context";
import { isOpenAt } from "./venue-schema";
import { MedusaError } from "@medusajs/framework/utils";
import type { FoodItem } from "./menu-schema";
import { cashierAuthorized } from "./cashier-menu";
import { menuApprovalRequired } from "./menu-review";
import { restaurantPaymentReady } from "./payments/catalog-readiness";
import { locationFeatureMap } from "./billing/access";
export async function publicFoodCatalog(
  container: MedusaContainer,
  venueId: string,
  options: { vendorId?: string; summary?: boolean } = {},
) {
  const db = accessDb(container);
  const venue = await db("hall_venue")
    .where({ id: venueId, active: true })
    .whereNull("deleted_at")
    .first();
  if (!venue)
    throw new MedusaError(MedusaError.Types.NOT_FOUND, "VENUE_UNAVAILABLE");
  const profile = await db("hall_venue_profile")
    .where({ venue_id: venueId })
    .whereNull("deleted_at")
    .first();
  const catalog = await catalogForContext(db, {
    venue,
    profile,
    table: { label: "", label_ar: "" },
    ordering_open:
      (profile?.ordering_open ?? true) && isOpenAt(profile?.hours || {}),
  }, options);
  const { table, ...publicCatalog } = catalog;
  return publicCatalog;
}
export async function foodCatalog(
  container: MedusaContainer,
  token: string,
  connection?: Knex,
) {
  const db = connection || accessDb(container),
    context = await qrContext(db, token);
  return catalogForContext(db, context);
}
async function catalogForContext(
  db: Knex,
  context: Pick<
    Awaited<ReturnType<typeof qrContext>>,
    "venue" | "profile" | "table" | "ordering_open"
  >,
  options: { vendorId?: string; summary?: boolean } = {},
) {
  // Read native seller status on the same transaction connection. Starting a
  // second pool checkout while holding a venue lock can exhaust the pool.
  const vendors: { id: string }[] = await db("hall_vendor as v")
    .join("seller as s", "s.id", "v.seller_id")
    .where({
      "v.venue_id": context.venue.id,
      "v.active": true,
      "s.status": "open",
    })
    .whereNull("v.deleted_at")
    .whereNull("s.deleted_at")
    .modify((query) => {
      if (options.vendorId) query.where("v.id", options.vendorId);
    })
    .select("v.id");
  const ids = vendors.map((v) => v.id);
  const subscriptionFeatures = await locationFeatureMap(db, ids);
  const [profiles, categories, items, assets]: [
    any[],
    { id: string; vendor_id: string; name: string; name_ar: string; position: number }[],
    (FoodItem & { id: string; vendor_id: string })[],
    { id: string; storage_key: string }[],
  ] = await Promise.all([
    db("hall_vendor_menu as m")
      .leftJoin("hall_menu_review as review", function () {
        this.on("review.vendor_id", "m.vendor_id").onNull("review.deleted_at");
      })
      .leftJoin("hall_vendor_contract as c", "c.vendor_id", "m.vendor_id")
      .whereIn("m.vendor_id", ids)
      .whereNull("m.deleted_at")
      .orderByRaw("coalesce(c.position,0) asc")
      .orderBy("m.name")
      .select("m.*", "review.status as review_status"),
    db("hall_food_category")
      .modify((query) => { if (options.summary) query.whereRaw("false"); })
      .whereIn("vendor_id", ids)
      .where({ active: true })
      .whereNull("deleted_at")
      .orderBy("position"),
    db("hall_food_item")
      .whereIn("vendor_id", ids)
      .where({ active: true })
      .whereNull("deleted_at")
      .orderBy("position"),
    db("hall_food_asset").whereIn("vendor_id", ids).whereNull("deleted_at"),
  ]);
  const assetsById = new Map(assets.map((asset) => [asset.id, asset]));
  const categoryIds = new Set(categories.map((category) => category.id));
  const references = options.summary ? [] : await db("hall_menu_import")
    .whereIn("vendor_id", ids).where({ status: "pending" }).whereNull("deleted_at")
    .orderBy("name").select("id", "vendor_id", "name", "category");
  const image = (id: string | null) => {
    const a = id ? assetsById.get(id) : undefined;
    return a ? `/api/media/${a.storage_key}` : null;
  };
  const logo = context.profile?.logo_asset_id
    ? await db("hall_food_asset as a")
        .join("hall_vendor as v", "v.id", "a.vendor_id")
        .where({
          "a.id": context.profile.logo_asset_id,
          "v.venue_id": context.venue.id,
        })
        .whereNull("a.deleted_at")
        .select("a.storage_key")
        .first()
    : null;
  const now = Date.now();
  const paymentConfigurations = await db("hall_payment_configuration")
    .where({ venue_id: context.venue.id, active: true }).whereNull("deleted_at")
    .select("vendor_id", "provider", "mode");
  return {
    venue: {
      id: context.venue.id,
      name: context.venue.name,
      logo: logo ? `/api/media/${logo.storage_key}` : null,
      accent_color: context.profile?.accent_color || "#97452d",
      name_ar: context.profile?.name_ar || context.venue.name,
    },
    table: { label: context.table.label, label_ar: context.table.label_ar },
    ordering_open: context.ordering_open,
    references: references.filter(r => subscriptionFeatures.get(r.vendor_id)?.includes("menu")),
    vendors: profiles.map((p) => {
      const cashier = cashierAuthorized(p, items);
      const paymentReady = cashier || (p.checkout_mode !== "cashier" && restaurantPaymentReady(paymentConfigurations, p.vendor_id, process.env.NODE_ENV, process.env.HALL_ENABLE_MOCK === "true"));
      const closed =
          !subscriptionFeatures.get(p.vendor_id)?.includes("ordering") ||
          !paymentReady ||
          p.closed ||
          (!cashier && menuApprovalRequired() && p.review_status !== "approved") ||
          !isOpenAt(p.hours, new Date(), p.closed_dates || []) ||
          !context.ordering_open,
        paused = p.paused_until && new Date(p.paused_until).getTime() > now,
        prep =
          p.temporary_prep_until &&
          new Date(p.temporary_prep_until).getTime() > now
            ? p.temporary_prep_minutes
            : p.prep_minutes;
      return {
        id: p.vendor_id,
        review_status: p.review_status || "draft",
        name: p.name,
        name_ar: p.name_ar,
        description: p.description,
        description_ar: p.description_ar,
        cuisine: p.cuisine,
        cuisine_ar: p.cuisine_ar,
        logo: image(p.appearance?.logo_id) || image(p.logo_id),
        cover: image(p.appearance?.cover_id),
        theme: p.appearance?.theme || "fresh",
        accent_color: p.appearance?.accent_color || null,
        status: closed ? "closed" : paused ? "busy" : "open",
        accepting_orders: !closed && !paused,
        subscription_ordering: !!subscriptionFeatures.get(p.vendor_id)?.includes("ordering"),
        payment_ready: paymentReady,
        payment_method: p.checkout_mode === "cashier" ? "cashier" : "online",
        prep_minutes: prep,
        table_delivery:
          p.table_delivery && (context.profile?.table_delivery ?? true),
        pickup: p.pickup && (context.profile?.pickup ?? true),
        pickup_instructions: p.pickup_instructions,
        pickup_instructions_ar: p.pickup_instructions_ar,
      };
    }),
    categories: categories.filter(c => subscriptionFeatures.get(c.vendor_id)?.includes("menu")).map((c) => ({
      id: c.id,
      vendor_id: c.vendor_id,
      name: c.name,
      name_ar: c.name_ar,
      position: c.position,
    })),
    items: items
      .filter((i) => categoryIds.has(i.category_id) && subscriptionFeatures.get(i.vendor_id)?.includes("menu"))
      .map((i) => ({
        id: i.id,
        vendor_id: i.vendor_id,
        category_id: i.category_id,
        name: i.name,
        name_ar: i.name_ar,
        description: i.description,
        description_ar: i.description_ar,
        price_fils: i.price_fils,
        vat_bps: i.vat_bps,
        price_includes_vat: i.price_includes_vat,
        modifiers: i.modifiers,
        allergens: i.allergens,
        dietary: i.dietary,
        image: image(i.image_id),
        available:
          i.available &&
          i.modifiers.every(
            (g: any) =>
              g.options.filter((o: any) => o.available).length >= g.min,
          ),
        version: i.version,
      })),
  };
}
