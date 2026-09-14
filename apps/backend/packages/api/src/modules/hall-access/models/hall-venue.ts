import { model } from "@medusajs/framework/utils";
const HallVenue = model.define("hall_venue", {
  id: model.id().primaryKey(),
  name: model.text(),
  active: model.boolean().default(true),
  timezone: model.text().default("Asia/Dubai"),
  currency: model.text().default("aed"),
});

export default HallVenue;
