import type { MedusaContainer } from "@medusajs/framework/types";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import HallAccessService from "../modules/hall-access/service";
import { HALL_ACCESS } from "../modules/hall-access";
export async function seedHallAccess(container: MedusaContainer) {
  if (process.env.NODE_ENV === "production" || !process.env.HALL_DEMO_PASSWORD)
    throw new Error("Local fixtures only");
  const hall = container.resolve<HallAccessService>(HALL_ACCESS),
    query = container.resolve(ContainerRegistrationKeys.QUERY);
  let [venue] = await hall.listHallVenues({ id: "hall_courtyard" });
  if (!venue)
    venue = await hall.createHallVenues({
      id: "hall_courtyard",
      name: "The Courtyard — fictional pilot venue",
    });
  const { data: sellers } = await query.graph({
    entity: "seller",
    fields: ["id", "email"],
    filters: {},
  });
  for (const seller of sellers.filter((s) =>
    [
      "ember@hall.example",
      "squeeze@hall.example",
      "crumb@hall.example",
      "rice@hall.example",
    ].includes(s.email),
  )) {
    let [vendor] = await hall.listHallVendors({ seller_id: seller.id });
    if (!vendor)
      vendor = await hall.createHallVendors({
        venue_id: venue.id,
        seller_id: seller.id,
      });
    const {
      data: [member],
    } = await query.graph({
      entity: "member",
      fields: ["id"],
      filters: { email: seller.email },
    });
    if (
      member &&
      !(
        await hall.listHallAssignments({
          actor_type: "member",
          actor_id: member.id,
        })
      ).length
    )
      await hall.createHallAssignments({
        actor_type: "member",
        actor_id: member.id,
        role: "vendor_admin",
        venue_id: venue.id,
        vendor_id: vendor.id,
        created_by: "local-seed",
      });
  }
}
