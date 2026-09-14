import { model } from "@medusajs/framework/utils";
const HallGuestCart = model.define("hall_guest_cart", {
  id: model.id().primaryKey(),
  session_id: model.text(),
  venue_id: model.text(),
  table_id: model.text(),
  qr_id: model.text(),
  status: model
    .enum(["open", "locked", "converted", "expired"])
    .default("open"),
  items: model.json().default([] as unknown as Record<string, unknown>),
  quote: model.json().default({}),
  fulfillment: model
    .enum(["table_delivery", "pickup"])
    .default("table_delivery"),
  guest_name: model.text().default(""),
  phone: model.text().default(""),
  receipt_email: model.text().default(""),
  locale: model.enum(["en", "ar"]).default("en"),
  terms_accepted_at: model.dateTime().nullable(),
  terms_version: model.text().nullable(),
  expires_at: model.dateTime(),
  scanned_at: model.dateTime(),
  version: model.number().default(1),
});
export default HallGuestCart;
