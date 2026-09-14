import type { ExecArgs } from "@medusajs/framework/types";
import { deliverStaffMail } from "../lib/staff-mail";
export default async function flushLocalMail({ container }: ExecArgs) {
  const database = new URL(process.env.DATABASE_URL!);
  if (
    process.env.NODE_ENV === "production" ||
    process.env.HALL_SMTP_HOST ||
    !["localhost", "127.0.0.1"].includes(database.hostname) ||
    database.port !== "25432"
  )
    throw new Error("Local test inbox only");
  await deliverStaffMail(container);
}
