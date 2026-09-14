import { model } from "@medusajs/framework/utils";
const HallTrackingToken = model.define("hall_tracking_token", {
  id: model.id().primaryKey(),
  master_id: model.text(),
  token_hash: model.text(),
  expires_at: model.dateTime(),
  revoked_at: model.dateTime().nullable(),
});
export default HallTrackingToken;
