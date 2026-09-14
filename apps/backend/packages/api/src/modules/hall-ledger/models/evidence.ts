import { model } from "@medusajs/framework/utils";
export default model.define("hall_provider_statement", {
  id: model.id().primaryKey(),
  venue_id: model.text(),
  master_id: model.text(),
  provider: model.text(),
  configuration_id: model.text().nullable(),
  external_id: model.text(),
  captured_fils: model.number(),
  refunded_fils: model.number(),
  provider_fee_fils: model.number(),
  net_fils: model.number(),
  reference: model.text(),
  observed_at: model.dateTime(),
  recorded_by: model.text(),
  reason: model.text(),
  command_key: model.text(),
  request_hash: model.text(),
});
