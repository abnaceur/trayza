import { model } from "@medusajs/framework/utils";
const HallAssignment = model.define("hall_assignment", {
  id: model.id().primaryKey(),
  actor_type: model.enum(["user", "member"]),
  actor_id: model.text(),
  role: model.enum([
    "platform_admin",
    "venue_admin",
    "vendor_admin",
    "kitchen_operator",
    "floor_runner",
    "support_auditor",
  ]),
  venue_id: model.text().nullable(),
  vendor_id: model.text().nullable(),
  expires_at: model.dateTime().nullable(),
  revoked_at: model.dateTime().nullable(),
  version: model.number().default(1),
  created_by: model.text(),
});

export default HallAssignment;
