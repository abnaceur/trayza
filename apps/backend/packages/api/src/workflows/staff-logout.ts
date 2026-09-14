import {
  createStep,
  StepResponse,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { randomUUID } from "node:crypto";
import { accessDb } from "../lib/staff-session";
type Input = {
  sessionId: string;
  identityId: string;
  actorId: string;
  all: boolean;
};
const logout = createStep(
  "hall-revoke-session",
  async (input: Input, { container }) => {
    await accessDb(container).transaction(async (trx) => {
      await trx("hall_session")
        .where({ auth_identity_id: input.identityId })
        .modify((q) => {
          if (!input.all) q.where({ id: input.sessionId });
        })
        .whereNull("revoked_at")
        .update({ revoked_at: new Date(), updated_at: new Date() });
      await trx("hall_access_audit").insert({
        id: `haa_${randomUUID()}`,
        actor_id: input.actorId,
        action: input.all
          ? "staff.sessions.revoke_all"
          : "staff.session.logout",
        target_id: input.sessionId,
        reason: "Self-service sign out",
        detail: "{}",
      });
    });
    return new StepResponse({ success: true });
  },
);
export const logoutStaff = createWorkflow(
  "hall-logout-staff",
  function (input: Input) {
    return new WorkflowResponse(logout(input));
  },
);
