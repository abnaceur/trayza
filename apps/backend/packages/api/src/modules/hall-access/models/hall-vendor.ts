import { model } from "@medusajs/framework/utils";
const HallVendor = model.define("hall_vendor", {
  id: model.id().primaryKey(),
  venue_id: model.text(),
  seller_id: model.text().unique(),
  active: model.boolean().default(true),
});

export default HallVendor;
