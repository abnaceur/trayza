import { model } from "@medusajs/framework/utils";
const HallPaymentAudit = model.define("hall_payment_audit", {
  id: model.id().primaryKey(),
  venue_id: model.text(),
  configuration_id: model.text().nullable(),
  attempt_id: model.text().nullable(),
  refund_id: model.text().nullable(),
  actor_key: model.text(),
  event: model.text(),
  reason: model.text(),
  metadata: model.json().default({}),
});
export default HallPaymentAudit;
