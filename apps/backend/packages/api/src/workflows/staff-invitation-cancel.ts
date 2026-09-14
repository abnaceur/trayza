import { randomUUID } from "node:crypto";
import {
  createStep,
  StepResponse,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { MedusaError } from "@medusajs/framework/utils";
import { accessDb } from "../lib/staff-session";
import { loadPrincipal, assignment, forbidden } from "../lib/staff-access";
import { canAssign } from "../modules/hall-access/policy";
type Input = {
  id: string;
  actorId: string;
  actorType: string;
  mfaVerified: boolean;
  reason: string;
};
const cancel = createStep(
  "hall-cancel-invitation",
  async (input: Input, { container }) => {
    await accessDb(container).transaction(async (trx) => {
      await trx.raw("select pg_advisory_xact_lock(hashtextextended(?, 0))", [
        "hall-staff-assignments",
      ]);
      const row = await trx("hall_access_token")
        .where({ id: input.id, kind: "invite" })
        .forUpdate()
        .first();
      if (!row)
        throw new MedusaError(
          MedusaError.Types.NOT_FOUND,
          "INVITATION_NOT_FOUND",
        );
      const principal = await loadPrincipal(
        container,
        input.actorType,
        input.actorId,
        input.mfaVerified,
      );
      const authorizationTime = Date.now();
      if (
        !canAssign(
          principal,
          { ...assignment(row), expiresAt: authorizationTime + 1 },
          authorizationTime,
        )
      )
        throw forbidden();
      if (row.used_at)
        throw new MedusaError(MedusaError.Types.CONFLICT, "INVITATION_CLOSED");
      await trx("hall_access_token")
        .where({ id: row.id })
        .update({ used_at: new Date(), updated_at: new Date() });
      await trx("hall_access_mail")
        .where({ token_id: row.id })
        .update({ status: "expired", encrypted_payload: null });
      await trx("hall_access_audit").insert({
        id: `haa_${randomUUID()}`,
        actor_id: input.actorId,
        action: "staff.invite.cancelled",
        target_id: row.id,
        venue_id: row.venue_id,
        vendor_id: row.vendor_id,
        reason: input.reason,
        detail: "{}",
      });
    });
    return new StepResponse({ success: true });
  },
);
export const cancelStaffInvitation = createWorkflow(
  "hall-cancel-staff-invitation",
  function (input: Input) {
    return new WorkflowResponse(cancel(input));
  },
);
