import { model } from "@medusajs/framework/utils";
const HallVenueProfile = model.define("hall_venue_profile", {
  id: model.id().primaryKey(),
  venue_id: model.text().unique(),
  name_ar: model.text().default(""),
  address: model.text().default(""),
  address_ar: model.text().default(""),
  support_email: model.text().default(""),
  tax_registration_number: model.text().default(""),
  logo_asset_id: model.text().nullable(),
  accent_color: model.text().default("#97452d"),
  ordering_open: model.boolean().default(true),
  closure_message: model.text().default(""),
  table_delivery: model.boolean().default(true),
  pickup: model.boolean().default(true),
  hours: model.json().default({}),
  allowed_vat_bps: model
    .json()
    .default([0, 500] as unknown as Record<string, unknown>),
  price_tax_mode: model.text().default("either"),
  version: model.number().default(1),
});
export default HallVenueProfile;
