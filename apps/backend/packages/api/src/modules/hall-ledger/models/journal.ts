import { model } from "@medusajs/framework/utils";
export default model.define("hall_ledger_journal", {
  id: model.id().primaryKey(),
  venue_id: model.text(),
  master_id: model.text(),
  refund_id: model.text().nullable(),
  kind: model.enum(["capture", "refund", "provider_fee"]),
  event_key: model.text(),
  amount_fils: model.number(),
  metadata: model.json().default({}),
  occurred_at: model.dateTime(),
  actor_key: model.text(),
});
