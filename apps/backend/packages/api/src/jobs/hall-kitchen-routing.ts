import { observedJob } from "../lib/observability";
import type { MedusaContainer } from "@medusajs/framework/types";
import { routeKitchenOutbox } from "../workflows/route-kitchen";
async function kitchenRouting(container: MedusaContainer) {
  if (process.env.NODE_ENV === "test") return;
  try {
    await routeKitchenOutbox(container).run({
      throwOnError: true,
      input: { limit: 100 },
    });
  } catch {
    throw new Error("JOB_FAILED");
  }
}
export const config = { name: "hall-kitchen-routing", schedule: "* * * * *" };

export default async function observed(container: MedusaContainer) {
  if (process.env.NODE_ENV === "test") return;
  await observedJob(container, "hall-kitchen-routing", () =>
    kitchenRouting(container),
  );
}
