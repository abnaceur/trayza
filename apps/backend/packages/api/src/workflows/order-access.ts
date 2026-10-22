import { randomUUID, randomBytes, createHash } from "node:crypto";
import {
  createStep,
  StepResponse,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { MedusaError } from "@medusajs/framework/utils";
import { accessDb } from "../lib/staff-session";
type Input = { credential: string; master_id: string };
const step = createStep(
  "hall-issue-order-access",
  async (input: Input, { container }) => {
    const result = await accessDb(container).transaction(async (trx) => {
      const session = await trx("hall_guest_session")
        .where({
          token_hash: createHash("sha256")
            .update(input.credential)
            .digest("hex"),
        })
        .where("expires_at", ">", new Date())
        .whereNull("deleted_at")
        .first();
      const order =
        session &&
        (await trx("hall_master_order")
          .where({ id: input.master_id, session_id: session.id })
          .forUpdate()
          .first());
      if (!order)
        throw new MedusaError(
          MedusaError.Types.NOT_FOUND,
          "TRACKING_UNAVAILABLE",
        );
      const expiry = Math.min(
        Date.now() + 72 * 3600000,
        new Date(order.created_at).getTime() + 7 * 86400000,
      );
      if (expiry <= Date.now())
        throw new MedusaError(
          MedusaError.Types.NOT_FOUND,
          "TRACKING_UNAVAILABLE",
        );
      const issued_tracking = randomBytes(32).toString("base64url");
      await trx("hall_tracking_token").insert({
        id: `htt_${randomUUID()}`,
        master_id: order.id,
        token_hash: createHash("sha256").update(issued_tracking).digest("hex"),
        expires_at: new Date(expiry),
      });
      const previous = await trx("hall_tracking_token")
        .where({ master_id: order.id })
        .whereNull("revoked_at")
        .orderBy("created_at", "desc")
        .offset(5)
        .select("id");
      if (previous.length)
        await trx("hall_tracking_token")
          .whereIn(
            "id",
            previous.map((r) => r.id),
          )
          .update({ revoked_at: new Date(), updated_at: new Date() });
      return {
        order_id: order.id,
        issued_tracking,
        expires_at: new Date(expiry).toISOString(),
      };
    });
    return new StepResponse(result);
  },
);
export const issueOrderAccess = createWorkflow(
  { name: "hall-issue-order-access", store: false },
  function (input: Input) {
    return new WorkflowResponse(step(input));
  },
);
