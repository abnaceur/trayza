import type { Knex } from "knex";
import { payloadHash } from "./canonical-json";
export const menuApprovalRequired = () => process.env.NODE_ENV === "production" || process.env.HALL_REQUIRE_MENU_APPROVAL === "true";
export const reviewChecks = ["branch_menu", "prices_tax", "options_allergens", "arabic", "image_rights", "restaurant_authority", "fulfillment_hours"] as const;
export async function menuReviewSnapshot(db: Knex, vendorId: string) {
  const [profile, categories, items, imports] = await Promise.all([
    db("hall_vendor_menu").where({ vendor_id: vendorId }).whereNull("deleted_at").first(),
    db("hall_food_category").where({ vendor_id: vendorId }).whereNull("deleted_at").orderBy("id"),
    db("hall_food_item").where({ vendor_id: vendorId }).whereNull("deleted_at").orderBy("id"),
    db("hall_menu_import").where({ vendor_id: vendorId }).whereNull("deleted_at").orderBy("id"),
  ]);
  const clean = (row: Record<string, unknown>) => Object.fromEntries(Object.entries(row).filter(([key]) => !["appearance", "appearance_draft", "created_at", "updated_at", "deleted_at", "version", "available", "closed", "paused_until", "pause_reason", "temporary_prep_minutes", "temporary_prep_until"].includes(key)));
  return { hash: payloadHash({ profile: profile ? clean(profile) : null, categories: categories.map(clean), items: items.map(clean), imports: imports.map(clean) }), itemCount: items.filter((item: any) => item.active).length, pendingImports: imports.filter((item: any) => item.status === "pending").length };
}
