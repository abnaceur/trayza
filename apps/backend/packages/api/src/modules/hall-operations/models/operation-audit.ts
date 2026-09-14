import { model } from "@medusajs/framework/utils";
const HallOperationAudit = model.define("hall_operation_audit", {
  id: model.id().primaryKey(),
  venue_id: model.text(),
  actor_id: model.text(),
  action: model.text(),
  target_id: model.text(),
  reason: model.text(),
  detail: model.json(),
});
export default HallOperationAudit;
