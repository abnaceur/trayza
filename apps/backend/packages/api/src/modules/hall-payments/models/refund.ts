import { model } from "@medusajs/framework/utils";
const HallRefund = model.define("hall_refund", {
  id: model.id().primaryKey(),
  venue_id: model.text(),
  master_id: model.text(),
  vendor_order_id: model.text().nullable(),
  attempt_id: model.text(),
  configuration_id: model.text().nullable(),
  provider: model.enum(["mock", "tap"]),
  amount_fils: model.number(),
  currency: model.text().default("AED"),
  allocations: model.json(),
  status: model
    .enum([
      "requested",
      "submitting",
      "pending",
      "succeeded",
      "failed",
      "review",
    ])
    .default("requested"),
  external_id: model.text().nullable(),
  command_key: model.text(),
  request_hash: model.text(),
  reason: model.text(),
  requested_by: model.text(),
  verified_at: model.dateTime().nullable(),
  last_checked_at: model.dateTime().nullable(),
  version: model.number().default(1),
});
export default HallRefund;
