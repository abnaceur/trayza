import {
  createStep,
  StepResponse,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { accessDb, unauthenticated } from "../lib/staff-session";
import { loadPrincipal, forbidden } from "../lib/staff-access";
type Input = {
  session_id: string;
  actorType: string;
  actorId: string;
  mfaVerified: boolean;
};
const step = createStep(
  "hall-renew-operational-session",
  async (input: Input, { container }) => {
    const result = await accessDb(container).transaction(async (trx) => {
      const session = await trx("hall_session")
        .where({
          id: input.session_id,
          actor_type: input.actorType,
          actor_id: input.actorId,
        })
        .whereNull("revoked_at")
        .whereNull("deleted_at")
        .forUpdate()
        .first();
      if (!session || Date.parse(session.expires_at) <= Date.now())
        throw unauthenticated();
      const p = await loadPrincipal(
        container,
        input.actorType,
        input.actorId,
        input.mfaVerified,
      );
      if (
        !p.active ||
        !p.assignments.length ||
        p.assignments.some(
          (a) =>
            !["vendor_admin", "kitchen_operator", "floor_runner"].includes(
              a.role,
            ),
        )
      )
        throw forbidden();
      const ceiling = new Date(session.created_at).getTime() + 8 * 3600000;
      if (ceiling <= Date.now()) throw unauthenticated();
      const expires = new Date(Math.min(Date.now() + 30 * 60000, ceiling));
      await trx("hall_session")
        .where({ id: session.id })
        .update({ expires_at: expires, updated_at: new Date() });
      return { expires_at: expires.toISOString() };
    });
    return new StepResponse(result);
  },
);
export const renewOperationalSession = createWorkflow(
  { name: "hall-renew-operational-session", store: false },
  function (input: Input) {
    return new WorkflowResponse(step(input));
  },
);
