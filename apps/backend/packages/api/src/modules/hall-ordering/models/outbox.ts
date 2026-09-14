import { model } from "@medusajs/framework/utils";
const HallOutbox = model.define("hall_outbox", {
  id: model.id().primaryKey(),
  venue_id: model.text(),
  aggregate_id: model.text(),
  kind: model.text(),
  status: model.enum(["pending", "done", "failed"]).default("pending"),
  attempts: model.number().default(0),
  available_at: model.dateTime(),
  processed_at: model.dateTime().nullable(),
  error_code: model.text().nullable(),
});
export default HallOutbox;
