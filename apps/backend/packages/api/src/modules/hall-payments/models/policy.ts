import { model } from "@medusajs/framework/utils";
export default model.define("hall_payment_policy", {
  id: model.id().primaryKey(),
  venue_id: model.text().unique(),
  allowed_providers: model.json(),
  default_provider: model.text(),
  vendor_setup_enabled: model.boolean().default(false),
  version: model.number().default(1),
});
