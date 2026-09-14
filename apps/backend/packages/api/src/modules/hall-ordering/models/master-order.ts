import { model } from "@medusajs/framework/utils";
const HallMasterOrder = model.define("hall_master_order", {
  id: model.id().primaryKey(),
  cart_id: model.text(),
  attempt_id: model.text(),
  venue_id: model.text(),
  session_id: model.text(),
  number: model.text(),
  table_id: model.text(),
  table_label: model.text(),
  table_label_ar: model.text(),
  fulfillment: model.enum(["table_delivery", "pickup"]),
  amount_fils: model.number(),
  refunded_fils: model.number().default(0),
  quote: model.json(),
  guest_details: model.json(),
  scanned_at: model.dateTime(),
  paid_at: model.dateTime(),
  status: model.text().default("PAID"),
  refund_status: model.enum(["none", "partial", "full"]).default("none"),
  version: model.number().default(1),
});
export default HallMasterOrder;
