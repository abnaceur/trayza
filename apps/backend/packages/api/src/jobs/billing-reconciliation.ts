import type { MedusaContainer } from "@medusajs/framework/types";
import { accessDb } from "../lib/staff-session";
import { observedJob } from "../lib/observability";
import { reconcileBilling } from "../workflows/billing-events";
export const config = {
  name: "hall-billing-reconciliation",
  schedule: "* * * * *",
};
export default async function billingReconciliation(
  container: MedusaContainer,
) {
  if (process.env.NODE_ENV === "test") return;
  await observedJob(container, config.name, async () => {
    await reconcileBilling(container).run({ throwOnError: true, input: {} });
    const db = accessDb(container);
    const attention = await db("hall_billing_account")
      .whereNotNull("sync_error")
      .first("id");
    const review = await db("hall_billing_command")
      .where({ status: "review" })
      .first("id");
    if (attention || review)
      throw new Error("BILLING_RECONCILIATION_NEEDS_ATTENTION");
  });
}
