import type { MedusaContainer } from "@medusajs/framework/types";
import { Modules } from "@medusajs/framework/utils";
import HallAccessService from "../modules/hall-access/service";
import { HALL_ACCESS } from "../modules/hall-access";
import { randomBytes } from "node:crypto";
import HallOperationsService from "../modules/hall-operations/service";
import { HALL_OPERATIONS } from "../modules/hall-operations";
export async function seedVenue(container: MedusaContainer) {
  if (process.env.NODE_ENV === "production" || !process.env.HALL_DEMO_PASSWORD)
    throw new Error("Local fixtures only");
  const service = container.resolve<HallOperationsService>(HALL_OPERATIONS),
    venue_id = "hall_courtyard";
  if (!(await service.listHallVenueProfiles({ venue_id })).length)
    await service.createHallVenueProfiles({
      venue_id,
      name_ar: "ذا كورت يارد — قاعة تجريبية خيالية",
      address: "Dubai — fictional training venue",
      address_ar: "دبي — قاعة تدريب خيالية",
      support_email: "support@hall.example",
    });
  const users = container.resolve(Modules.USER),
    auth = container.resolve(Modules.AUTH),
    access = container.resolve<HallAccessService>(HALL_ACCESS);
  let [manager] = await users.listUsers({ email: "venue@hall.example" });
  if (!manager) {
    manager = await users.createUsers({
      email: "venue@hall.example",
      first_name: "Fictional",
      last_name: "Venue manager",
    });
    const registered = await auth.register("emailpass", {
      body: { email: manager.email, password: process.env.HALL_DEMO_PASSWORD },
    });
    if (!registered.authIdentity)
      throw new Error("Unable to create local venue manager");
    await auth.updateAuthIdentities({
      id: registered.authIdentity.id,
      app_metadata: { user_id: manager.id },
    });
    await access.createHallAssignments({
      actor_type: "user",
      actor_id: manager.id,
      role: "venue_admin",
      venue_id,
      created_by: "local-seed",
    });
  }
  for (const [id, name, name_ar] of [
    ["zone_garden", "Garden room", "قاعة الحديقة"],
    ["zone_gallery", "Gallery", "الرواق"],
  ])
    if (!(await service.listHallSeatingZones({ id })).length)
      await service.createHallSeatingZones({ id, venue_id, name, name_ar });
  for (let n = 1; n <= 30; n++) {
    const id = `table_courtyard_${String(n).padStart(2, "0")}`;
    if ((await service.listHallTables({ id })).length) continue;
    await service.createHallTables({
      id,
      venue_id,
      zone_id: n <= 15 ? "zone_garden" : "zone_gallery",
      label: `Table ${String(n).padStart(2, "0")}`,
      label_ar: `طاولة ${n}`,
    });
    await service.createHallQrCodes({
      venue_id,
      table_id: id,
      token: randomBytes(32).toString("base64url"),
      created_by: "local-seed",
    });
  }
}
