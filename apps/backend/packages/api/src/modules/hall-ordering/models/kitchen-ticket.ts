import { model } from "@medusajs/framework/utils";
const HallKitchenTicket = model.define("hall_kitchen_ticket", {
  id: model.id().primaryKey(),
  vendor_order_id: model.text(),
  venue_id: model.text(),
  vendor_id: model.text(),
  routed_at: model.dateTime(),
  seen_at: model.dateTime().nullable(),
});
export default HallKitchenTicket;
