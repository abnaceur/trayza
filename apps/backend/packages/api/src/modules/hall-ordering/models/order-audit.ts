import { model } from "@medusajs/framework/utils";
const HallOrderAudit = model.define("hall_order_audit", {
  id: model.id().primaryKey(),
  venue_id: model.text(),
  master_id: model.text().nullable(),
  vendor_order_id: model.text().nullable(),
  attempt_id: model.text().nullable(),
  actor_id: model.text(),
  event: model.text(),
  before_state: model.text().nullable(),
  after_state: model.text().nullable(),
  reason: model.text(),
  metadata: model.json().default({}),
});
export default HallOrderAudit;
