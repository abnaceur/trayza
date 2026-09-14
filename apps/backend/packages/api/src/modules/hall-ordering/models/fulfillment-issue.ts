import { model } from "@medusajs/framework/utils";
const HallFulfillmentIssue = model.define("hall_fulfillment_issue", {
  id: model.id().primaryKey(),
  venue_id: model.text(),
  master_id: model.text(),
  actor_key: model.text(),
  reason: model.text(),
  resolved_at: model.dateTime().nullable(),
  resolved_by: model.text().nullable(),
});
export default HallFulfillmentIssue;
