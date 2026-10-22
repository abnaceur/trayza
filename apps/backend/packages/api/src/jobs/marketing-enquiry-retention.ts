import type { MedusaContainer } from "@medusajs/framework/types";
import { accessDb } from "../lib/staff-session";
export default async function marketingEnquiryRetention(
  container: MedusaContainer,
) {
  await accessDb(container)("hall_marketing_enquiry")
    .where("created_at", "<=", new Date(Date.now() - 180 * 86400000))
    .delete();
}
export const config = {
  name: "marketing-enquiry-retention",
  schedule: "0 * * * *",
};
