import { observedJob } from "../lib/observability";
import type { MedusaContainer } from "@medusajs/framework/types";
import {
  queueNotifications,
  deliverNotifications,
} from "../workflows/notifications";
async function notifications(container: MedusaContainer) {
  if (process.env.NODE_ENV === "test") return;
  try {
    await queueNotifications(container).run({
      throwOnError: true,
      input: { limit: 100 },
    });
    await deliverNotifications(container).run({
      throwOnError: true,
      input: { limit: 20 },
    });
  } catch {
    throw new Error("JOB_FAILED");
  }
}
export const config = { name: "hall-notifications", schedule: "* * * * *" };

export default async function observed(container: MedusaContainer) {
  if (process.env.NODE_ENV === "test") return;
  await observedJob(container, "hall-notifications", () =>
    notifications(container),
  );
}
