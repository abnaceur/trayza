import { model } from "@medusajs/framework/utils";
export default model.define("hall_settlement_period", {
  id: model.id().primaryKey(),
  venue_id: model.text(),
  date: model.text(),
  cutoff_at: model.dateTime(),
  statement: model.json(),
  closed_by: model.text(),
  reason: model.text(),
  command_key: model.text(),
  request_hash: model.text(),
});
