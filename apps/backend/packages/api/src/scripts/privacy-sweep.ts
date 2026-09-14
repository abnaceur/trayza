import type { ExecArgs } from "@medusajs/framework/types";
import { privacyRetention } from "../lib/privacy-retention";
export default async function sweep({ container }: ExecArgs) {
  const days = Number(process.env.HALL_RETENTION_DAYS || 90),
    execute = process.env.HALL_RETENTION_EXECUTE === "true";
  if (execute && process.env.HALL_RETENTION_APPROVED !== "true")
    throw new Error(
      "Record the venue retention approval before executing anonymization",
    );
  const result = await privacyRetention(container, {
    days,
    execute,
    actor: "deployment-retention",
    reason: process.env.HALL_RETENTION_REASON || "Retention policy dry run",
  });
  process.stdout.write(
    JSON.stringify({ event: "privacy.sweep", execute, ...result }) + "\n",
  );
}
