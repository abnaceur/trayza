import { model } from "@medusajs/framework/utils";
export default model.define("hall_vendor_contract", {
  id: model.id().primaryKey(),
  venue_id: model.text(),
  vendor_id: model.text().unique(),
  contact_email: model.text(),
  contract_reference: model.text().default(""),
  position: model.number().default(0),
  version: model.number().default(1),
});
