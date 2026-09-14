import { model } from "@medusajs/framework/utils";
export default model.define("hall_bank_settlement", {
  id: model.id().primaryKey(), venue_id: model.text(), configuration_id: model.text(),
  statement_ids: model.json(), amount_fils: model.number(), reference: model.text(),
  evidence_reference: model.text(), evidence_sha256: model.text(), paid_at: model.dateTime(),
  status: model.enum(["pending", "verified", "rejected"]).default("pending"),
  recorded_by: model.text(), reviewed_by: model.text().nullable(), reviewed_at: model.dateTime().nullable(),
});
