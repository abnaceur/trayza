import { model } from "@medusajs/framework/utils";
export default model.define("hall_notification", {
  id: model.id().primaryKey(),
  venue_id: model.text(),
  master_id: model.text().nullable(),
  event_key: model.text().unique(),
  channel: model.enum(["email", "sms"]),
  payload_ciphertext: model.text(),
  status: model
    .enum(["pending", "sent", "failed", "expired"])
    .default("pending"),
  attempts: model.number().default(0),
  available_at: model.dateTime(),
  sent_at: model.dateTime().nullable(),
  error_code: model.text().nullable(),
});
