import { model } from "@medusajs/framework/utils";
const HallVendorOrder = model.define("hall_vendor_order", {
  id: model.id().primaryKey(),
  master_id: model.text(),
  venue_id: model.text(),
  vendor_id: model.text(),
  vendor_name: model.text(),
  vendor_name_ar: model.text(),
  lines: model.json(),
  total_fils: model.number(),
  refunded_fils: model.number().default(0),
  prep_minutes: model.number(),
  status: model
    .enum([
      "NEW",
      "ACCEPTED",
      "REJECTED",
      "PREPARING",
      "READY",
      "OUT_FOR_TABLE_DELIVERY",
      "COLLECTED",
      "DELIVERED",
      "CANCELLED",
    ])
    .default("NEW"),
  accepted_at: model.dateTime().nullable(),
  preparing_at: model.dateTime().nullable(),
  ready_at: model.dateTime().nullable(),
  fulfilled_at: model.dateTime().nullable(),
  claimed_by: model.text().nullable(),
  claimed_at: model.dateTime().nullable(),
  version: model.number().default(1),
});
export default HallVendorOrder;
