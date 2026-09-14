import { model } from "@medusajs/framework/utils";
export default model.define("hall_menu_import", {
  id: model.id().primaryKey(), venue_id: model.text(), vendor_id: model.text(),
  name: model.text(), category: model.text(), source_url: model.text(), source_branch: model.text(),
  price_fils: model.number().nullable(), status: model.enum(["pending", "imported", "dismissed"]).default("pending"),
  item_id: model.text().nullable(), version: model.number().default(1),
});
