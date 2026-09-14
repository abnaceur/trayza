import { model } from "@medusajs/framework/utils";
const HallAccessMail = model.define("hall_access_mail", {
  id: model.id().primaryKey(),
  token_id: model.text(),
  encrypted_payload: model.text().nullable(),
  status: model
    .enum(["pending", "sent", "failed", "expired"])
    .default("pending"),
  attempts: model.number().default(0),
  next_attempt_at: model.dateTime(),
  sent_at: model.dateTime().nullable(),
  last_error: model.text().nullable(),
});
export default HallAccessMail;
