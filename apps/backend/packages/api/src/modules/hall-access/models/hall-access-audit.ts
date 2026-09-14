import { model } from "@medusajs/framework/utils";
const HallAccessAudit = model.define("hall_access_audit", {
  id: model.id().primaryKey(),
  actor_id: model.text(),
  action: model.text(),
  target_id: model.text(),
  venue_id: model.text().nullable(),
  vendor_id: model.text().nullable(),
  reason: model.text(),
  detail: model.json(),
});

export default HallAccessAudit;
