import type { MedusaContainer } from "@medusajs/framework/types";
import { accessDb } from "../lib/staff-session";
import { deliverStaffMail } from "../lib/staff-mail";
export default async function staffMailJob(container: MedusaContainer) {
  await deliverStaffMail(container);
  await accessDb(container)("hall_mfa_use")
    .where("expires_at", "<", new Date())
    .delete();
  await accessDb(container)("hall_auth_limit")
    .where("expires_at", "<", new Date())
    .delete();
}
export const config = { name: "hall-staff-mail", schedule: "* * * * *" };
