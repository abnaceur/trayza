import { model } from "@medusajs/framework/utils";
const HallFoodAsset = model.define("hall_food_asset", {
  id: model.id().primaryKey(),
  vendor_id: model.text(),
  storage_key: model.text().unique(),
  content_hash: model.text(),
  bytes: model.number(),
  width: model.number(),
  height: model.number(),
  created_by: model.text(),
});
export default HallFoodAsset;
