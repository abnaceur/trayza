import { model } from "@medusajs/framework/utils";
const HallTable = model.define("hall_table", {
  id: model.id().primaryKey(),
  venue_id: model.text(),
  zone_id: model.text(),
  label: model.text(),
  label_ar: model.text(),
  active: model.boolean().default(true),
  version: model.number().default(1),
});
export default HallTable;
