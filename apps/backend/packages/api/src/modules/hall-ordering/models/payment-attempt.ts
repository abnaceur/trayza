import { model } from "@medusajs/framework/utils";
const HallPaymentAttempt = model.define("hall_payment_attempt", {
  id: model.id().primaryKey(),
  cart_id: model.text(),
  session_id: model.text(),
  venue_id: model.text(),
  provider: model.enum(["mock", "tap", "cashier"]),
  configuration_id: model.text().nullable(),
  status: model
    .enum(["created", "pending", "captured", "failed", "cancelled", "review"])
    .default("created"),
  amount_fils: model.number(),
  currency: model.text().default("AED"),
  external_id: model.text().nullable(),
  checkout_url: model.text().nullable(),
  command_key: model.text(),
  request_hash: model.text(),
  snapshot: model.json(),
  captured_at: model.dateTime().nullable(),
  last_checked_at: model.dateTime().nullable(),
  version: model.number().default(1),
});
export default HallPaymentAttempt;
