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
import {
  allocate,
  sumMoney,
  type JournalLine,
} from "../modules/hall-ordering/finance";
import { captureLedger, postJournal } from "./ledger-posting";
export const statementSchema = z
  .object({
    master_id: z.string().max(100),
    key: z.string().uuid(),
    captured_fils: z.number().int().min(0).max(100000000),
    refunded_fils: z.number().int().min(0).max(100000000),
    provider_fee_fils: z.number().int().min(0).max(100000000),
    net_fils: z.number().int().min(-100000000).max(100000000),
    reference: z.string().trim().min(3).max(200),
    reason: z.string().trim().min(3).max(500),
  })
  .strict()
  .refine(
    (d) =>
      d.refunded_fils <= d.captured_fils &&
      d.net_fils === d.captured_fils - d.refunded_fils - d.provider_fee_fils,
  );
type Input = {
  actorType: string;
  actorId: string;
  mfaVerified: boolean;
  data: z.infer<typeof statementSchema>;
};
const step = createStep(
  "hall-record-provider-statement",
  async (input: Input, { container }) => {
    const d = statementSchema.parse(input.data),
      db = accessDb(container),
      actor = `${input.actorType}:${input.actorId}`;
    const result = await db.transaction(async (trx) => {
      const order = await trx("hall_master_order")
        .where({ id: d.master_id })
        .forUpdate()
        .first();
      if (!order) throw forbidden();
      const p = await loadPrincipal(
        container,
        input.actorType,
        input.actorId,
        input.mfaVerified,
      );
      if (
        !canAccess(p, "settlement.close", {
          venueId: order.venue_id,
          vendorId: null,
        })
      )
        throw forbidden();
      const hash = payloadHash({ actor, ...d }),
        old = await trx("hall_provider_statement")
          .where({ venue_id: order.venue_id, command_key: d.key })
          .first();
      if (old) {
        if (old.request_hash !== hash)
          throw new MedusaError(
            MedusaError.Types.CONFLICT,
            "IDEMPOTENCY_PAYLOAD_CHANGED",
          );
        return { id: old.id };
      }
      const a = await trx("hall_payment_attempt")
          .where({ id: order.attempt_id })
          .first(),
        capture = await captureLedger(trx, order, a),
        id = `hps_${randomUUID()}`;
      await trx("hall_provider_statement").insert({
        id,
        venue_id: order.venue_id,
        master_id: order.id,
        provider: a.provider,
        configuration_id: a.configuration_id,
        external_id: a.external_id,
        captured_fils: d.captured_fils,
        refunded_fils: d.refunded_fils,
        provider_fee_fils: d.provider_fee_fils,
        net_fils: d.net_fils,
        reference: d.reference,
        observed_at: new Date(),
        recorded_by: actor,
        reason: d.reason,
        command_key: d.key,
        request_hash: hash,
      });
      if (
        d.captured_fils === order.amount_fils &&
        d.refunded_fils === order.refunded_fils
      ) {
        const previous = await trx("hall_ledger_journal").where({
            master_id: order.id,
            kind: "provider_fee",
          }),
          prior = previous.reduce((n, j) => n + j.metadata.fee_delta_fils, 0),
          delta = d.provider_fee_fils - prior;
        if (delta) {
          const direct = capture.metadata.collection_model === "restaurant_direct";
          const lines: JournalLine[] = [
              {
                account: direct ? "restaurant_provider_memo" : "provider_receivable",
                debit: delta < 0 ? -delta : 0,
                credit: delta > 0 ? delta : 0,
              },
            ],
            weights = capture.metadata.vendors.map((v: any) => ({
              id: v.id,
              amount: v.gross_fils,
            })),
            proportional =
              (direct || a.snapshot.payment?.settings?.provider_fee_treatment ===
                "proportional_vendor") &&
              sumMoney(weights.map((w: any) => w.amount)) > 0;
          if (proportional) {
            const before = allocate(prior, weights),
              after = allocate(d.provider_fee_fils, weights);
            for (const w of weights) {
              const share = after[w.id] - before[w.id];
              if (share)
                lines.push({
                  account: direct ? "restaurant_net_memo" : "vendor_payable",
                  vendorId: w.id,
                  debit: share > 0 ? share : 0,
                  credit: share < 0 ? -share : 0,
                });
            }
          } else
            lines.push({
              account: "provider_fee_expense",
              debit: delta > 0 ? delta : 0,
              credit: delta < 0 ? -delta : 0,
            });
          await postJournal(
            trx,
            {
              venue_id: order.venue_id,
              master_id: order.id,
              kind: "provider_fee",
              event_key: `provider-fee:${id}`,
              amount_fils: sumMoney(lines.map((l) => l.debit)),
              metadata: {
                collection_model: capture.metadata.collection_model || "venue",
                fee_delta_fils: delta,
                statement_id: id,
                reference: d.reference,
                vendors: proportional
                  ? weights.map((w: any) => ({ id: w.id }))
                  : [],
              },
              occurred_at: new Date(),
              actor_key: actor,
            },
            lines,
          );
        }
      }
      await trx("hall_payment_audit").insert({
        id: `hpaudit_${randomUUID()}`,
        venue_id: order.venue_id,
        attempt_id: a.id,
        actor_key: actor,
        event: "provider.statement_recorded",
        reason: d.reason,
        metadata: JSON.stringify({ statement_id: id, reference: d.reference }),
      });
      return { id };
    });
    return new StepResponse(result);
  },
);
export const recordProviderStatement = createWorkflow(
  { name: "hall-record-provider-statement", store: false },
  function (input: Input) {
    return new WorkflowResponse(step(input));
  },
);
