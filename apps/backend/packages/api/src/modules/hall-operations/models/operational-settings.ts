import { model } from "@medusajs/framework/utils";
export default model.define("hall_operational_settings", {
  id: model.id().primaryKey(),
  venue_id: model.text().unique(),
  email_receipts: model.boolean().default(true),
  sms_updates: model.boolean().default(false),
  browser_updates: model.boolean().default(true),
  acknowledgement_seconds: model.number().default(60),
  late_seconds: model.number().default(300),
  offline_seconds: model.number().default(45),
  alert_email: model.text().default(""),
  notification_templates: model.json().default({}),
  version: model.number().default(1),
});
