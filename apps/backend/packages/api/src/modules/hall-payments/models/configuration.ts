import { model } from "@medusajs/framework/utils";
const HallPaymentConfiguration = model.define("hall_payment_configuration", {
  id: model.id().primaryKey(),
  venue_id: model.text(),
  vendor_id: model.text().nullable(),
  version: model.number(),
  provider: model.enum(["mock", "tap"]),
  mode: model.enum(["test", "live"]),
  active: model.boolean().default(false),
  merchant_id: model.text(),
  secret_ciphertext: model.text().nullable(),
  secret_reference: model.text().nullable(),
  secret_fingerprint: model.text().nullable(),
  settings: model.json(),
  checks: model.json().default({}),
  created_by: model.text(),
});
export default HallPaymentConfiguration;
