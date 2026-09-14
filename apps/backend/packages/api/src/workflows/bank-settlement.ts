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
import { reauthenticatePaymentAdmin } from "../lib/payments/reauthenticate";
import { payloadHash } from "../lib/canonical-json";
export const bankSettlementSchema = z
  .object({
    venue_id: z.string().min(1).max(100),
    key: z.string().uuid(),
    password: z.string().min(1).max(1024),
    reason: z.string().trim().min(3).max(500),
    command: z.discriminatedUnion("action", [
      z
        .object({
          action: z.literal("record"),
          configuration_id: z.string().min(1).max(100),
          statement_ids: z.array(z.string().min(1).max(100)).min(1).max(100),
          amount_fils: z.number().int().min(1).max(100000000),
          reference: z.string().trim().min(3).max(200),
          evidence_reference: z.string().trim().min(10).max(500),
          evidence_sha256: z.string().regex(/^[a-f0-9]{64}$/),
          paid_at: z.string().datetime(),
        })
        .strict(),
      z
        .object({
          action: z.literal("review"),
          id: z.string().min(1).max(100),
          decision: z.enum(["verified", "rejected"]),
        })
        .strict(),
    ]),
  })
  .strict();
type Input = {
  actorType: string;
  actorId: string;
  identityId: string;
  mfaVerified: boolean;
  data: z.infer<typeof bankSettlementSchema>;
};
const conflict = (code: string) =>
  new MedusaError(MedusaError.Types.CONFLICT, code);
const step = createStep(
  "hall-bank-settlement",
  async (input: Input, { container }) => {
    const d = bankSettlementSchema.parse(input.data),
      db = accessDb(container),
      actor = `${input.actorType}:${input.actorId}`;
    const permission = async () => {
      const p = await loadPrincipal(
        container,
        input.actorType,
        input.actorId,
        input.mfaVerified,
      );
      if (
        !canAccess(p, "settlement.close", {
          venueId: d.venue_id,
          vendorId: null,
        })
      )
        throw forbidden();
    };
    await permission();
    await reauthenticatePaymentAdmin(container, input.identityId, d.password);
    const result = await db.transaction(async (trx) => {
      await trx.raw("select pg_advisory_xact_lock(hashtextextended(?,0))", [
        `hall-bank:${d.venue_id}`,
      ]);
      await permission();
      const hash = payloadHash({
        actor,
        venue_id: d.venue_id,
        reason: d.reason,
        command: d.command,
      });
      const old = await trx("hall_payment_command")
        .where({ venue_id: d.venue_id, command_key: d.key })
        .first();
      if (old) {
        if (old.request_hash !== hash)
          throw conflict("IDEMPOTENCY_PAYLOAD_CHANGED");
        return old.result;
      }
      const c = d.command;
      let row: any;
      if (c.action === "record") {
        const config = await trx("hall_payment_configuration")
          .where({ id: c.configuration_id, venue_id: d.venue_id })
          .first();
        if (!config) throw forbidden();
        if (config.provider === "mock" || config.mode !== "live")
          throw conflict("LIVE_BANK_EVIDENCE_REQUIRED");
        if (
          new Date(c.paid_at).getTime() > Date.now() ||
          new Set(c.statement_ids).size !== c.statement_ids.length
        )
          throw conflict("INVALID_BANK_EVIDENCE");
        const statements = await trx("hall_provider_statement")
          .where({ venue_id: d.venue_id, configuration_id: config.id })
          .whereIn("id", c.statement_ids);
        if (
          statements.length !== c.statement_ids.length ||
          new Set(statements.map((s) => s.master_id)).size !== statements.length
        )
          throw forbidden();
        for (const s of statements) {
          const order = await trx("hall_master_order")
            .where({ id: s.master_id })
            .forUpdate()
            .first();
          const latest = await trx("hall_provider_statement")
            .where({ master_id: s.master_id })
            .orderBy("created_at", "desc")
            .orderBy("id", "desc")
            .first();
          if (
            latest.id !== s.id ||
            s.captured_fils !== order.amount_fils ||
            s.refunded_fils !== order.refunded_fils
          )
            throw conflict("STATEMENT_NOT_RECONCILED");
        }
        if (statements.reduce((n, s) => n + s.net_fils, 0) !== c.amount_fils)
          throw conflict("BANK_AMOUNT_MISMATCH");
        const existing = await trx("hall_bank_settlement")
          .where({ configuration_id: config.id })
          .whereNot({ status: "rejected" });
        if (
          existing.some(
            (b) =>
              b.reference === c.reference ||
              b.statement_ids.some((id: string) =>
                c.statement_ids.includes(id),
              ),
          )
        )
          throw conflict("BANK_EVIDENCE_ALREADY_ALLOCATED");
        const allocatedIds = existing.flatMap((b) => b.statement_ids);
        if (
          allocatedIds.length &&
          (await trx("hall_provider_statement")
            .whereIn("id", allocatedIds)
            .whereIn(
              "master_id",
              statements.map((s) => s.master_id),
            )
            .first())
        )
          throw conflict("ORDER_BANK_EVIDENCE_ALREADY_ALLOCATED");
        row = {
          id: `hbs_${randomUUID()}`,
          venue_id: d.venue_id,
          configuration_id: config.id,
          statement_ids: c.statement_ids,
          amount_fils: c.amount_fils,
          reference: c.reference,
          evidence_reference: c.evidence_reference,
          evidence_sha256: c.evidence_sha256,
          paid_at: c.paid_at,
          status: "pending",
          recorded_by: actor,
        };
        await trx("hall_bank_settlement").insert({
          ...row,
          statement_ids: JSON.stringify(row.statement_ids),
        });
      } else {
        row = await trx("hall_bank_settlement")
          .where({ id: c.id, venue_id: d.venue_id })
          .forUpdate()
          .first();
        if (!row) throw forbidden();
        if (row.recorded_by === actor)
          throw conflict("INDEPENDENT_REVIEW_REQUIRED");
        if (
          row.status !== "pending" &&
          !(row.status === "verified" && c.decision === "rejected")
        )
          throw conflict("BANK_REVIEW_ALREADY_COMPLETE");
        await trx("hall_bank_settlement").where({ id: row.id }).update({
          status: c.decision,
          reviewed_by: actor,
          reviewed_at: new Date(),
          updated_at: new Date(),
        });
        row.previous_status = row.status;
        row.status = c.decision;
      }
      const result = { id: row.id, status: row.status };
      await trx("hall_payment_audit").insert({
        id: `hpaudit_${randomUUID()}`,
        venue_id: d.venue_id,
        configuration_id: row.configuration_id,
        actor_key: actor,
        event: `bank_settlement.${c.action}`,
        reason: d.reason,
        metadata: JSON.stringify({
          ...result,
          previous_status: row.previous_status || null,
          evidence_sha256: row.evidence_sha256,
        }),
      });
      await trx("hall_payment_command").insert({
        id: `hpcmd_${randomUUID()}`,
        venue_id: d.venue_id,
        command_key: d.key,
        request_hash: hash,
        result: JSON.stringify(result),
      });
      return result;
    });
    return new StepResponse(result);
  },
);
export const manageBankSettlement = createWorkflow(
  { name: "hall-manage-bank-settlement", store: false },
  function (input: Input) {
    return new WorkflowResponse(step(input));
  },
);
