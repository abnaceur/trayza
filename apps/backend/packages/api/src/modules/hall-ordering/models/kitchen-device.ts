import { model } from "@medusajs/framework/utils";
const HallKitchenDevice = model.define("hall_kitchen_device", {
  id: model.id().primaryKey(),
  venue_id: model.text(),
  vendor_id: model.text(),
  device_key: model.text(),
  actor_key: model.text(),
  label: model.text(),
  last_seen_at: model.dateTime(),
  revoked_at: model.dateTime().nullable(),
});
export default HallKitchenDevice;
