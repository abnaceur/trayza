import { model } from "@medusajs/framework/utils";
export default model.define("hall_order_correction", {
  id: model.id().primaryKey(),
  venue_id: model.text(),
  master_id: model.text(),
  table_id: model.text(),
  table_label: model.text(),
  table_label_ar: model.text(),
  actor_key: model.text(),
  reason: model.text(),
});
