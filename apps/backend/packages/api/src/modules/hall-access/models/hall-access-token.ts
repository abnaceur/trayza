import { model } from "@medusajs/framework/utils";
const HallAccessToken = model.define("hall_access_token", {
  id: model.id().primaryKey(),
  kind: model.enum(["invite", "reset"]),
  token_hash: model.text().unique(),
  email: model.text(),
  actor_type: model.text().default("user"),
  auth_identity_id: model.text().nullable(),
  credential_stamp: model.text().nullable(),
  role: model.text().nullable(),
  venue_id: model.text().nullable(),
  vendor_id: model.text().nullable(),
  assignment_expires_at: model.dateTime().nullable(),
  expires_at: model.dateTime(),
  used_at: model.dateTime().nullable(),
  created_by: model.text(),
  creator_type: model.text(),
  creator_mfa: model.boolean().default(false),
});
export default HallAccessToken;
