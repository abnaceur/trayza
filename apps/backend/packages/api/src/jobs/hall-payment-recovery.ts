import { observedJob } from "../lib/observability";
import type { MedusaContainer } from "@medusajs/framework/types";
import { recoverPayments } from "../workflows/recover-payments";
async function paymentRecovery(container: MedusaContainer) {
  if (process.env.NODE_ENV === "test") return;
  try {
    await recoverPayments(container).run({ throwOnError: true, input: {} });
  } catch {
    throw new Error("JOB_FAILED");
  }
}
export const config = { name: "hall-payment-recovery", schedule: "* * * * *" };

export default async function observed(container: MedusaContainer) {
  if (process.env.NODE_ENV === "test") return;
  await observedJob(container, "hall-payment-recovery", () =>
    paymentRecovery(container),
  );
}
