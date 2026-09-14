import type { ExecArgs } from "@medusajs/framework/types";
import { bootstrapResearchHall } from "./bootstrap-reem-mall";

export default async function bootstrapAlWahdaMall(args: ExecArgs) {
  return bootstrapResearchHall(args, {
    slug: "al-wahda-mall",
    prefix: "wahda",
    venueId: "hall_al_wahda_mall",
    count: 42,
    nameAr: "الوحدة مول — نسخة تجريبية",
  });
}
