import { model } from "@medusajs/framework/utils";
const HallSession = model.define("hall_session", {
  id: model.id().primaryKey(),
  auth_identity_id: model.text(),
  actor_type: model.text(),
  actor_id: model.text(),
  credential_stamp: model.text(),
  expires_at: model.dateTime(),
  revoked_at: model.dateTime().nullable(),
});

export default HallSession;
