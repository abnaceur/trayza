import {
  createStep,
  StepResponse,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { accessDb } from "../lib/staff-session";
import { assertMockAllowed } from "../lib/payments/mock";
type Input = {
  attempt_id: string;
  outcome: "captured" | "failed" | "cancelled";
};
const step = createStep(
  "hall-mock-payment-outcome",
  async (input: Input, { container }) => {
    assertMockAllowed();
    if (!["captured", "failed", "cancelled"].includes(input.outcome))
      throw new Error("INVALID_MOCK_OUTCOME");
    const result = await accessDb(container).transaction(async (trx) => {
      const row = await trx("hall_mock_transaction")
        .where({ attempt_id: input.attempt_id })
        .forUpdate()
        .first();
      if (!row) throw new Error("PAYMENT_NOT_FOUND");
      if (row.status !== "pending" && row.status !== input.outcome)
        throw new Error("PAYMENT_ALREADY_FINAL");
      await trx("hall_mock_transaction")
        .where({ id: row.id })
        .update({ status: input.outcome, updated_at: new Date() });
      return { attempt_id: input.attempt_id, status: input.outcome };
    });
    return new StepResponse(result);
  },
);
/** Internal local/sandbox simulator. No public route may accept a live capture claim. */
export const mockPaymentOutcome = createWorkflow(
  { name: "hall-mock-payment-outcome", store: false },
  function (input: Input) {
    return new WorkflowResponse(step(input));
  },
);
