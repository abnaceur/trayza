import { randomUUID } from "node:crypto";
import {
  createStep,
  StepResponse,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import {
  ContainerRegistrationKeys,
  MedusaError,
} from "@medusajs/framework/utils";
import { accessDb } from "../lib/staff-session";
import { assignment, loadPrincipal, forbidden } from "../lib/staff-access";
import { canAssign } from "../modules/hall-access/policy";

type Command = {
  actorType: string;
  actorId: string;
  mfaVerified: boolean;
  action: "grant" | "revoke";
  reason: string;
  target: {
    actor_type?: string;
    actor_id?: string;
    role?: string;
    venue_id?: string | null;
    vendor_id?: string | null;
    expires_at?: string | null;
    id?: string;
    version?: number;
  };
};
const change = createStep(
  "hall-change-assignment",
  async (input: Command, { container }) => {
    const result = await accessDb(container).transaction(async (trx) => {
      // Serialize grants and revocations, including the last-administrator check.
      await trx.raw("select pg_advisory_xact_lock(hashtextextended(?, 0))", [
        "hall-staff-assignments",
      ]);
      const principal = await loadPrincipal(
        container,
        input.actorType,
        input.actorId,
        input.mfaVerified,
      );
      let row: any;
      if (input.action === "grant") {
        row = {
          ...input.target,
          id: `ha_${randomUUID()}`,
          created_by: input.actorId,
          version: 1,
        };
        if (!canAssign(principal, assignment(row))) throw forbidden();
        const query = container.resolve(ContainerRegistrationKeys.QUERY);
        const {
          data: [actor],
        } = await query.graph(
          {
            entity: row.actor_type,
            fields: ["id"],
            filters: { id: row.actor_id },
          },
          { cache: { enable: false } },
        );
        if (!actor)
          throw new MedusaError(
            MedusaError.Types.INVALID_DATA,
            "STAFF_ACTOR_NOT_FOUND",
          );
        if (
          row.venue_id &&
          !(await trx("hall_venue")
            .where({ id: row.venue_id, active: true })
            .whereNull("deleted_at")
            .first())
        )
          throw forbidden();
        if (
          row.vendor_id &&
          !(await trx("hall_vendor")
            .where({ id: row.vendor_id, venue_id: row.venue_id, active: true })
            .whereNull("deleted_at")
            .first())
        )
          throw forbidden();
        const duplicate = await trx("hall_assignment")
          .where({
            actor_type: row.actor_type,
            actor_id: row.actor_id,
            role: row.role,
            venue_id: row.venue_id,
            vendor_id: row.vendor_id,
          })
          .whereNull("revoked_at")
          .whereNull("deleted_at")
          .first();
        if (duplicate)
          throw new MedusaError(
            MedusaError.Types.CONFLICT,
            "ASSIGNMENT_EXISTS",
          );
        await trx("hall_assignment").insert(row);
      } else {
        row = await trx("hall_assignment")
          .where({ id: input.target.id })
          .whereNull("deleted_at")
          .first();
        if (!row)
          throw new MedusaError(
            MedusaError.Types.NOT_FOUND,
            "ASSIGNMENT_NOT_FOUND",
          );
        // A current delegator can revoke an expired grant as well.
        const authorizationTime = Date.now();
        if (
          !canAssign(
            principal,
            { ...assignment(row), expiresAt: authorizationTime + 1 },
            authorizationTime,
          )
        )
          throw forbidden();
        if (row.version !== input.target.version || row.revoked_at)
          throw new MedusaError(
            MedusaError.Types.CONFLICT,
            "ASSIGNMENT_CHANGED",
          );
        if (row.role === "platform_admin") {
          const other = await trx("hall_assignment")
            .where({ role: "platform_admin" })
            .whereNot({ id: row.id })
            .whereNull("revoked_at")
            .whereNull("deleted_at")
            .where((q) =>
              q.whereNull("expires_at").orWhere("expires_at", ">", new Date()),
            )
            .first();
          if (!other)
            throw new MedusaError(
              MedusaError.Types.NOT_ALLOWED,
              "LAST_PLATFORM_ADMIN",
            );
        }
        await trx("hall_assignment")
          .where({ id: row.id, version: row.version })
          .update({
            revoked_at: new Date(),
            updated_at: new Date(),
            version: row.version + 1,
          });
      }
      // All existing sessions must sign in again after any privilege change.
      await trx("hall_session")
        .where({ actor_type: row.actor_type, actor_id: row.actor_id })
        .whereNull("revoked_at")
        .update({ revoked_at: new Date(), updated_at: new Date() });
      await trx("hall_access_audit").insert({
        id: `haa_${randomUUID()}`,
        actor_id: input.actorId,
        action: `staff.assignment.${input.action}`,
        target_id: row.id,
        venue_id: row.venue_id,
        vendor_id: row.vendor_id,
        reason: input.reason,
        detail: JSON.stringify({
          role: row.role,
          actor_id: row.actor_id,
          actor_type: row.actor_type,
          version: row.version,
        }),
      });
      return {
        id: row.id,
        version: input.action === "revoke" ? row.version + 1 : row.version,
      };
    });
    // One atomic commit owns both the assignment and audit. A failed transaction
    // rolls back; no downstream step may compensate a security revocation.
    return new StepResponse(result);
  },
);
export const changeStaffAssignment = createWorkflow(
  "hall-change-staff-assignment",
  function (input: Command) {
    return new WorkflowResponse(change(input));
  },
);
