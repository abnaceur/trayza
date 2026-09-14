import { observedJob } from "../lib/observability";
import type { MedusaContainer } from "@medusajs/framework/types";
import { backfillLedger } from "../workflows/backfill-ledger";
async function ledgerRecovery(container: MedusaContainer) {
  if (process.env.NODE_ENV === "test") return;
  try {
    await backfillLedger(container).run({
      throwOnError: true,
      input: { limit: 100 },
    });
  } catch {
    throw new Error("JOB_FAILED");
  }
}
export const config = { name: "hall-ledger-recovery", schedule: "* * * * *" };

export default async function observed(container: MedusaContainer) {
  if (process.env.NODE_ENV === "test") return;
  await observedJob(container, "hall-ledger-recovery", () =>
    ledgerRecovery(container),
  );
}
