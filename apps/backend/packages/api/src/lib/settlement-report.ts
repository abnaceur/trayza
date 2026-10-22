import type { Knex } from "knex";
export function dubaiDay(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("INVALID_REPORT_DATE");
  const start = new Date(`${date}T00:00:00+04:00`);
  if (
    !Number.isFinite(start.getTime()) ||
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Dubai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(start) !== date
  )
    throw new Error("INVALID_REPORT_DATE");
  return { start, end: new Date(start.getTime() + 86400000) };
}
export async function settlementReport(
  db: Knex | Knex.Transaction,
  venue: string,
  date: string,
  vendorId?: string,
  cutoff = new Date(),
) {
  const { start, end } = dubaiDay(date),
    until = new Date(Math.min(end.getTime(), cutoff.getTime()));
  const journals = await db("hall_ledger_journal")
    .where({ venue_id: venue })
    .where("created_at", ">=", start)
    .where("created_at", "<", until)
    .orderBy("created_at")
    .orderBy("id");
  const ids = journals.map((j) => j.id),
    entries = ids.length
      ? await db("hall_ledger_entry").whereIn("journal_id", ids)
      : [];
  const vendors = await db("hall_vendor as v")
    .leftJoin("hall_vendor_menu as m", "m.vendor_id", "v.id")
    .where("v.venue_id", venue)
    .select("v.id", "m.name", "m.name_ar");
  const sum = (rows: any[], field: string) =>
      rows.reduce((n, r) => n + Number(r[field] || 0), 0),
    balance = (account: string, rows = entries) =>
      sum(
        rows.filter((l) => l.account === account),
        "credit_fils",
      ) -
      sum(
        rows.filter((l) => l.account === account),
        "debit_fils",
      );
  const reportVendors = vendors
    .filter((v) => !vendorId || v.id === vendorId)
    .map((v) => {
      const local = entries.filter((e) => e.vendor_id === v.id),
        capture = journals
          .filter((j) => j.kind === "capture")
          .flatMap((j) => j.metadata.vendors || [])
          .filter((r: any) => r.id === v.id),
        refund = journals
          .filter((j) => j.kind === "refund")
          .flatMap((j) => j.metadata.vendors || [])
          .filter((r: any) => r.id === v.id);
      return {
        id: v.id,
        name: v.name || v.id,
        name_ar: v.name_ar || v.name || v.id,
        gross_fils: sum(capture, "gross_fils"),
        refunded_fils: sum(refund, "gross_fils"),
        commission_fils: balance("venue_commission", local),
        net_fils:
          balance("vendor_payable", local) +
          balance("restaurant_net_memo", local) + balance("restaurant_cashier_net_memo", local),
        mall_payable_fils: balance("vendor_payable", local),
        restaurant_direct_net_fils: balance("restaurant_net_memo", local),
        cashier_collected_fils: balance("restaurant_cashier_net_memo", local),
        provider_fee_fils:
          sum(capture, "gross_fils") -
          sum(refund, "gross_fils") -
          balance("venue_commission", local) -
          balance("vendor_payable", local) -
          balance("restaurant_net_memo", local) - balance("restaurant_cashier_net_memo", local),
        vat_fils: sum(capture, "vat_fils") - sum(refund, "vat_fils"),
        orders: capture.length,
      };
    });
  const masterIds = [...new Set(journals.map((j) => j.master_id))],
    orders = masterIds.length
      ? await db("hall_master_order").whereIn("id", masterIds)
      : [],
    attempts = orders.length
      ? await db("hall_payment_attempt").whereIn(
          "id",
          orders.map((o) => o.attempt_id),
        )
      : [],
    statements = masterIds.length
      ? await db("hall_provider_statement")
          .whereIn("master_id", masterIds)
          .orderBy("created_at", "desc")
          .orderBy("id", "desc")
      : [],
    providerPending: any[] = [],
    bankPending: string[] = [];
  const verifiedBank = await db("hall_bank_settlement")
    .where({ venue_id: venue, status: "verified" })
    .whereNull("deleted_at");
  for (const o of orders) {
    const a = attempts.find((a) => a.id === o.attempt_id),
      s = statements.find((s) => s.master_id === o.id);
    if (["mock", "cashier"].includes(a?.provider)) continue;
    if (
      !s ||
      s.captured_fils !== o.amount_fils ||
      s.refunded_fils !== o.refunded_fils ||
      !verifiedBank.some(
        (b) =>
          b.configuration_id === a?.configuration_id &&
          b.statement_ids.includes(s.id),
      )
    )
      bankPending.push(o.id);
    if (
      !s ||
      s.captured_fils !== o.amount_fils ||
      s.refunded_fils !== o.refunded_fils
    )
      providerPending.push({
        master_id: o.id,
        number: o.number,
        external_id: a?.external_id,
        reason: !s ? "STATEMENT_REQUIRED" : "PROVIDER_AMOUNT_DIFFERENCE",
        difference_fils: s
          ? s.captured_fils -
            s.refunded_fils -
            (o.amount_fils - o.refunded_fils)
          : null,
      });
  }
  const unposted = vendorId
    ? 0
    : Number(
        (
          await db("hall_master_order as o")
            .where({ "o.venue_id": venue, "o.payment_status": "paid" })
            .whereNotExists(
              db("hall_ledger_journal as j")
                .select("j.id")
                .whereRaw("j.master_id=o.id and j.kind='capture'"),
            )
            .count("* as n")
            .first()
        )?.n || 0,
      );
  const providerNet = -balance("provider_receivable"),
    commission = balance("venue_commission"),
    serviceFee = balance("venue_service_fee"),
    feeExpense = -balance("provider_fee_expense"),
    vendorNet = balance("vendor_payable"),
    difference = providerNet - vendorNet - commission - serviceFee + feeExpense;
  return {
    date,
    currency: "AED",
    timezone: "Asia/Dubai",
    cutoff_at: cutoff.toISOString(),
    vendors: reportVendors,
    ...(!vendorId
      ? {
          captured_fils: sum(
            journals.filter((j) => j.kind === "capture"),
            "amount_fils",
          ),
          refunded_fils: sum(
            journals.filter((j) => j.kind === "refund"),
            "amount_fils",
          ),
          provider_net_fils: providerNet,
          cashier_collected_fils: balance("restaurant_cashier_net_memo"),
          restaurant_direct_net_fils: balance("restaurant_net_memo"),
          restaurant_direct_provider_net_fils: -balance(
            "restaurant_provider_memo",
          ),
          restaurant_direct_difference_fils:
            -balance("restaurant_provider_memo") -
            balance("restaurant_net_memo"),
          // Reconciliation records are not evidence of money arriving at a bank.
          bank_settlement_verified:
            orders.some(
              (o) =>
                !["mock", "cashier"].includes(attempts.find((a) => a.id === o.attempt_id)?.provider),
            ) && bankPending.length === 0,
          bank_verification_method: "independent_manual_review",
          bank_unverified_orders: bankPending,
          venue_commission_fils: commission,
          venue_service_fee_fils: serviceFee,
          venue_provider_fee_fils: feeExpense,
          vendor_net_fils: vendorNet,
          difference_fils: difference,
          provider_exceptions: providerPending,
          unposted_orders: unposted,
        }
      : {}),
    transactions: journals
      .filter(
        (j) =>
          !vendorId ||
          (j.metadata.vendors || []).some((v: any) => v.id === vendorId),
      )
      .map((j) => ({
        id: j.id,
        master_id: j.master_id,
        kind: j.kind,
        collection_model: j.metadata.collection_model || "venue",
        amount_fils:
          j.kind === "provider_fee"
            ? vendorId
              ? -balance(
                  j.metadata.collection_model === "restaurant_direct"
                    ? "restaurant_net_memo"
                    : "vendor_payable",
                  entries.filter(
                    (e) => e.journal_id === j.id && e.vendor_id === vendorId,
                  ),
                )
              : j.metadata.fee_delta_fils
            : vendorId
              ? (j.metadata.vendors || []).find((v: any) => v.id === vendorId)
                  ?.gross_fils || 0
              : j.amount_fils,
        occurred_at: j.occurred_at,
        posted_at: j.created_at,
      })),
    journal_count: journals.filter(
      (j) =>
        !vendorId ||
        (j.metadata.vendors || []).some((v: any) => v.id === vendorId),
    ).length,
  };
}
