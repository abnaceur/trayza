import { model } from "@medusajs/framework/utils";
const HallGuestSession = model.define("hall_guest_session", {
  id: model.id().primaryKey(),
  token_hash: model.text().unique(),
  expires_at: model.dateTime(),
  last_seen_at: model.dateTime(),
});
export default HallGuestSession;
