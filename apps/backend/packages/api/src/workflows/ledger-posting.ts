import { randomUUID } from "node:crypto";
import type { Knex } from "knex";
import {
  capturePosting,
  refundPosting,
  proportionalCumulative,
} from "../lib/ledger-math";
import {
  assertBalanced,
  type JournalLine,
} from "../modules/hall-ordering/finance";
export async function postJournal(
  trx: Knex.Transaction,
  data: {
    venue_id: string;
    master_id: string;
    refund_id?: string;
    kind: string;
    event_key: string;
    amount_fils: number;
    metadata: any;
    occurred_at: Date | string;
    actor_key: string;
  },
  lines: JournalLine[],
) {
  await trx.raw("select pg_advisory_xact_lock(hashtextextended(?,0))", [
    `hall-ledger:${data.venue_id}`,
  ]);
  const existing = await trx("hall_ledger_journal")
    .where({ venue_id: data.venue_id, event_key: data.event_key })
    .first();
  if (existing) return existing;
  assertBalanced(lines);
  const id = `hlj_${randomUUID()}`;
  const [journal] = await trx("hall_ledger_journal")
    .insert({ ...data, id, metadata: JSON.stringify(data.metadata) })
    .returning("*");
  await trx("hall_ledger_entry").insert(
    lines.map((l) => ({
      id: `hle_${randomUUID()}`,
      journal_id: id,
      venue_id: data.venue_id,
      vendor_id: l.vendorId || null,
      account: l.account,
      debit_fils: l.debit,
      credit_fils: l.credit,
    })),
  );
  return journal;
}
export async function captureLedger(
  trx: Knex.Transaction,
  order: any,
  attempt: any,
) {
  if (order.payment_status === "unpaid" || !order.paid_at) throw new Error("PAYMENT_NOT_COLLECTED");
  if (attempt.provider === "cashier") {
    const v = order.quote.vendors[0];
    return postJournal(trx, {venue_id:order.venue_id,master_id:order.id,kind:"capture",event_key:`capture:${order.id}`,amount_fils:order.amount_fils,
      metadata:{collection_model:"restaurant_cashier",provider:"cashier",provider_fee_known:true,service_fee_fils:0,service_fee_vat_fils:0,
        vendors:[{id:v.id,gross_fils:order.amount_fils,net_fils:order.amount_fils,commission_fils:0,vat_fils:order.quote.vat_fils}]},
      occurred_at:order.paid_at,actor_key:"cashier"},[
      {account:"restaurant_cashier_memo",debit:order.amount_fils,credit:0,vendorId:v.id},
      {account:"restaurant_cashier_net_memo",debit:0,credit:order.amount_fils,vendorId:v.id}]);
  }
  const original = capturePosting(
    order.quote,
    attempt.snapshot.payment?.settings,
  );
  return postJournal(
    trx,
    {
      venue_id: order.venue_id,
      master_id: order.id,
      kind: "capture",
      event_key: `capture:${order.id}`,
      amount_fils: order.amount_fils,
      metadata: {
        collection_model: original.collection_model,
        vendors: original.vendors,
        service_fee_fils: order.quote.service_fee_fils,
        service_fee_vat_fils: original.service_fee_vat_fils,
        configuration_id: attempt.configuration_id,
        provider: attempt.provider,
        external_id: attempt.external_id,
        provider_fee_known: attempt.provider === "mock",
      },
      occurred_at: order.paid_at,
      actor_key: "system",
    },
    original.lines,
  );
}
export async function refundLedger(
  trx: Knex.Transaction,
  refund: any,
  order: any,
) {
  const attempt = await trx("hall_payment_attempt")
      .where({ id: order.attempt_id })
      .first(),
    capture = await captureLedger(trx, order, attempt),
    vendors = await trx("hall_vendor_order").where({ master_id: order.id }),
    prior = await trx("hall_ledger_journal")
      .where({ master_id: order.id, kind: "refund" })
      .whereNot({ refund_id: refund.id }),
    totals: Record<string, number> = {};
  for (const j of prior)
    for (const v of j.metadata.vendors)
      totals[v.id] = (totals[v.id] || 0) + v.gross_fils;
  const posted = refundPosting(capture.metadata, refund, vendors, totals);
  const taxLines = refund.allocations.lines.map((a: any) => {
    const line = vendors
      .find((v) => v.id === a.vendor_order_id)
      ?.lines.find((l: any) => l.line_id === a.line_id);
    if (!line) throw new Error("REFUND_LINE_MISSING");
    const before = prior
      .flatMap((j) => j.metadata.lines || [])
      .filter((l: any) => l.line_id === a.line_id)
      .reduce((n, l) => n + l.amount_fils, 0);
    return {
      ...a,
      vat_fils:
        proportionalCumulative(
          line.vat_fils,
          before + a.amount_fils,
          line.total_fils,
        ) - proportionalCumulative(line.vat_fils, before, line.total_fils),
    };
  });
  for (const v of posted.vendors) {
    const orderId = vendors.find((o) => o.vendor_id === v.id)?.id;
    v.vat_fils = taxLines
      .filter((l: any) => l.vendor_order_id === orderId)
      .reduce((n: number, l: any) => n + l.vat_fils, 0);
  }
  const priorFee = prior.reduce(
      (n, j) => n + (j.metadata.service_fee_fils || 0),
      0,
    ),
    feeTax = order.quote.service_fee_fils
      ? proportionalCumulative(
          capture.metadata.service_fee_vat_fils,
          priorFee + refund.allocations.service_fee_fils,
          order.quote.service_fee_fils,
        ) -
        proportionalCumulative(
          capture.metadata.service_fee_vat_fils,
          priorFee,
          order.quote.service_fee_fils,
        )
      : 0;
  return postJournal(
    trx,
    {
      venue_id: order.venue_id,
      master_id: order.id,
      refund_id: refund.id,
      kind: "refund",
      event_key: `refund:${refund.id}`,
      amount_fils: refund.amount_fils,
      metadata: {
        collection_model: capture.metadata.collection_model || "venue",
        vendors: posted.vendors,
        lines: taxLines,
        service_fee_vat_fils: feeTax,
        service_fee_fils: refund.allocations.service_fee_fils,
        external_id: refund.external_id,
      },
      occurred_at: refund.verified_at || new Date(),
      actor_key: refund.requested_by,
    },
    posted.lines,
  );
}
