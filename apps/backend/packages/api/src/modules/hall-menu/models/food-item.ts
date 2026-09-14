import { model } from "@medusajs/framework/utils";
const HallFoodItem = model.define("hall_food_item", {
  id: model.id().primaryKey(),
  vendor_id: model.text(),
  category_id: model.text(),
  native_product_id: model.text().nullable(),
  name: model.text(),
  name_ar: model.text(),
  description: model.text().default(""),
  description_ar: model.text().default(""),
  price_fils: model.number(),
  vat_bps: model.number().default(500),
  price_includes_vat: model.boolean().default(true),
  image_id: model.text().nullable(),
  modifiers: model.json().default([] as unknown as Record<string, unknown>),
  allergens: model.json().default([] as unknown as Record<string, unknown>),
  dietary: model.json().default([] as unknown as Record<string, unknown>),
  available: model.boolean().default(true),
  active: model.boolean().default(true),
  position: model.number().default(0),
  version: model.number().default(1),
});
export default HallFoodItem;
