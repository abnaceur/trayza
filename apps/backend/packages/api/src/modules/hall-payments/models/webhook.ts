import { model } from "@medusajs/framework/utils";
const HallPaymentWebhook = model.define("hall_payment_webhook", {
  id: model.id().primaryKey(),
  configuration_id: model.text(),
  venue_id: model.text(),
  event_key: model.text(),
  external_id: model.text(),
  object_type: model.enum(["charge", "refund"]),
  status: model.enum(["pending", "processed", "failed"]).default("pending"),
  attempts: model.number().default(0),
  available_at: model.dateTime(),
  processed_at: model.dateTime().nullable(),
  error_code: model.text().nullable(),
  safe_payload: model.json(),
});
export default HallPaymentWebhook;
