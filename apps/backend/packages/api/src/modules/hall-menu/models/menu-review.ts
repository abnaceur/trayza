import { model } from "@medusajs/framework/utils";
export default model.define("hall_menu_review", {
  id: model.id().primaryKey(), venue_id: model.text(), vendor_id: model.text().unique(),
  status: model.enum(["draft", "submitted", "approved", "rejected"]).default("draft"),
  version: model.number().default(1), content_hash: model.text(),
  checklist: model.json().default({}), evidence_reference: model.text().default(""),
  submitted_by: model.text(), reviewed_by: model.text().nullable(),
  review_note: model.text().default(""),
});
