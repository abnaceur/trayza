import { model } from "@medusajs/framework/utils";
const HallSeatingZone = model.define("hall_seating_zone", {
  id: model.id().primaryKey(),
  venue_id: model.text(),
  name: model.text(),
  name_ar: model.text(),
  active: model.boolean().default(true),
  version: model.number().default(1),
});
export default HallSeatingZone;
