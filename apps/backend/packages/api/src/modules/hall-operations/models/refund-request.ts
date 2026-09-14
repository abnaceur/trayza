import { model } from "@medusajs/framework/utils";
export default model.define("hall_refund_request", {
  id: model.id().primaryKey(),
  venue_id: model.text(),
  vendor_id: model.text(),
  vendor_order_id: model.text(),
  master_id: model.text(),
  requested_by: model.text(),
  reason: model.text(),
  status: model.enum(["open", "resolved"]).default("open"),
  resolved_by: model.text().nullable(),
  resolved_at: model.dateTime().nullable(),
  resolution: model.text().nullable(),
});
