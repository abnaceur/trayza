import { randomUUID } from "node:crypto";
import { z } from "zod";
import { MedusaError } from "@medusajs/framework/utils";
import {
  createStep,
  StepResponse,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { accessDb } from "../lib/staff-session";
import { loadPrincipal, forbidden } from "../lib/staff-access";
import { canAccess } from "../modules/hall-access/policy";
import { payloadHash } from "../lib/canonical-json";
import { dubaiDay, settlementReport } from "../lib/settlement-report";
export const closeSettlementSchema = z
  .object({
    venue_id: z.string().max(100),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    key: z.string().uuid(),
    reason: z.string().trim().min(3).max(500),
  })
  .strict();
type Input = {
  actorType: string;
  actorId: string;
  mfaVerified: boolean;
  data: z.infer<typeof closeSettlementSchema>;
};
const step = createStep(
  "hall-close-settlement",
  async (input: Input, { container }) => {
    const d = closeSettlementSchema.parse(input.data),
      db = accessDb(container),
      actor = `${input.actorType}:${input.actorId}`,
      range = dubaiDay(d.date);
    if (range.end.getTime() > Date.now())
      throw new MedusaError(
        MedusaError.Types.CONFLICT,
        "SERVICE_DAY_NOT_FINISHED",
      );
    const result = await db.transaction(async (trx) => {
      await trx.raw("select pg_advisory_xact_lock(hashtextextended(?,0))", [
        `hall-ledger:${d.venue_id}`,
      ]);
      if (!(input.actorType === "system" && input.actorId === "hall-settlement-worker")) {
        const p=await loadPrincipal(container,input.actorType,input.actorId,input.mfaVerified);
        if(!canAccess(p,"settlement.close",{venueId:d.venue_id,vendorId:null})) throw forbidden();
      }
      const hash = payloadHash({ actor, ...d }),
        old = await trx("hall_settlement_period")
          .where({ venue_id: d.venue_id, command_key: d.key })
          .first();
      if (old) {
        if (old.request_hash !== hash)
          throw new MedusaError(
            MedusaError.Types.CONFLICT,
            "IDEMPOTENCY_PAYLOAD_CHANGED",
          );
        return { id: old.id };
      }
      if (
        await trx("hall_settlement_period")
          .where({ venue_id: d.venue_id, date: d.date })
          .first()
      )
        throw new MedusaError(
          MedusaError.Types.CONFLICT,
          "SETTLEMENT_ALREADY_CLOSED",
        );
      const statement = await settlementReport(trx, d.venue_id, d.date);
      if (
        statement.difference_fils !== 0 ||
        statement.restaurant_direct_difference_fils !== 0 ||
        statement.provider_exceptions?.length
      )
        throw new MedusaError(
          MedusaError.Types.CONFLICT,
          "RECONCILIATION_REQUIRED",
        );
      const pending = await trx("hall_refund")
        .where({ venue_id: d.venue_id })
        .whereNotIn("status", ["succeeded", "failed"])
        .where("created_at", "<", range.end)
        .first();
      const unposted = await trx("hall_master_order as o")
        .where({ "o.venue_id": d.venue_id })
        .where("o.created_at", "<", range.end)
        .whereNotExists(
          trx("hall_ledger_journal as j")
            .select("j.id")
            .whereRaw("j.master_id=o.id and j.kind='capture'"),
        )
        .first();
      if (pending || unposted)
        throw new MedusaError(
          MedusaError.Types.CONFLICT,
          "PENDING_FINANCIAL_WORK",
        );
      const id = `hsp_${randomUUID()}`;
      await trx("hall_settlement_period").insert({
        id,
        venue_id: d.venue_id,
        date: d.date,
        cutoff_at: new Date(),
        statement: JSON.stringify(statement),
        closed_by: actor,
        reason: d.reason,
        command_key: d.key,
        request_hash: hash,
      });
      await trx("hall_payment_audit").insert({
        id: `hpaudit_${randomUUID()}`,
        venue_id: d.venue_id,
        actor_key: actor,
        event: "settlement.closed",
        reason: d.reason,
        metadata: JSON.stringify({ period_id: id, date: d.date }),
      });
      return { id };
    });
    return new StepResponse(result);
  },
);
export const closeSettlement = createWorkflow(
  { name: "hall-close-settlement", store: false },
  function (input: Input) {
    return new WorkflowResponse(step(input));
  },
);
