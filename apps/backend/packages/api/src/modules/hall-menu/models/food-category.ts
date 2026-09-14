import { model } from "@medusajs/framework/utils";
const HallFoodCategory = model.define("hall_food_category", {
  id: model.id().primaryKey(),
  vendor_id: model.text(),
  name: model.text(),
  name_ar: model.text(),
  position: model.number().default(0),
  active: model.boolean().default(true),
  version: model.number().default(1),
});
export default HallFoodCategory;
