import { model } from "@medusajs/framework/utils";
const HallQrCode = model.define("hall_qr_code", {
  id: model.id().primaryKey(),
  venue_id: model.text(),
  table_id: model.text(),
  token: model.text().unique(),
  revoked_at: model.dateTime().nullable(),
  expires_at: model.dateTime().nullable(),
  last_scan_at: model.dateTime().nullable(),
  scan_count: model.number().default(0),
  created_by: model.text(),
});
export default HallQrCode;
