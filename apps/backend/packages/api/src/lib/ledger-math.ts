import {
  money,
  sumMoney,
  percentage,
  assertBalanced,
  type JournalLine,
} from "../modules/hall-ordering/finance";
export function proportionalCumulative(
  total: number,
  part: number,
  whole: number,
) {
  money(total);
  money(part);
  money(whole);
  if (whole <= 0 || part > whole) throw new Error("INVALID_REFUND_FRACTION");
  return Number(
    (BigInt(total) * BigInt(part) + BigInt(whole) / 2n) / BigInt(whole),
  );
}
export function capturePosting(quote: any, settings: any) {
  const direct = settings?.settlement_mode === "restaurant";
  if (direct && (settings?.merchant_of_record !== "restaurant" ||
    quote.vendors.length !== 1 || quote.service_fee_fils ||
    settings.commission_bps || settings.commission_fixed_fils ||
    Object.keys(settings.vendor_overrides || {}).length))
    throw new Error("INVALID_RESTAURANT_ACCOUNTING");
  const vendors = quote.vendors.map((v: any) => {
    const rule = settings?.vendor_overrides?.[v.id] ||
        settings || { commission_bps: 0, commission_fixed_fils: 0 },
      commission = Math.min(
        v.total_fils,
        sumMoney([
          percentage(v.total_fils, rule.commission_bps),
          rule.commission_fixed_fils,
        ]),
      );
    return {
      id: v.id,
      gross_fils: v.total_fils,
      commission_fils: commission,
      net_fils: v.total_fils - commission,
      vat_fils: sumMoney(
        quote.lines
          .filter((l: any) => l.vendor_id === v.id)
          .map((l: any) => l.vat_fils),
      ),
    };
  });
  const lines: JournalLine[] = [
    { account: direct ? "restaurant_provider_memo" : "provider_receivable", debit: quote.total_fils, credit: 0 },
  ];
  for (const v of vendors) {
    if (v.net_fils)
      lines.push({
        account: direct ? "restaurant_net_memo" : "vendor_payable",
        vendorId: v.id,
        debit: 0,
        credit: v.net_fils,
      });
    if (v.commission_fils)
      lines.push({
        account: "venue_commission",
        vendorId: v.id,
        debit: 0,
        credit: v.commission_fils,
      });
  }
  if (quote.service_fee_fils)
    lines.push({
      account: "venue_service_fee",
      debit: 0,
      credit: quote.service_fee_fils,
    });
  assertBalanced(lines);
  return {
    collection_model: direct ? "restaurant_direct" : "venue",
    vendors,
    lines,
    service_fee_vat_fils: quote.service_fee_vat_fils || 0,
  };
}
export function refundPosting(
  original: any,
  refund: any,
  vendorOrders: any[],
  priorRefunded: Record<string, number>,
) {
  // Read the immutable capture, never today's merchant configuration.
  const direct = original.collection_model === "restaurant_direct";
  const lines: JournalLine[] = [
      { account: direct ? "restaurant_provider_memo" : "provider_receivable", debit: 0, credit: refund.amount_fils },
    ],
    vendors: any[] = [];
  for (const vendorId of new Set<string>(
    refund.allocations.lines.map(
      (l: any) =>
        vendorOrders.find((v) => v.id === l.vendor_order_id)?.vendor_id,
    ),
  )) {
    const snap = original.vendors.find((v: any) => v.id === vendorId),
      order = vendorOrders.find((v) => v.vendor_id === vendorId);
    if (!snap || !order) throw new Error("REFUND_VENDOR_MISSING");
    const amount = sumMoney(
        refund.allocations.lines
          .filter((l: any) => l.vendor_order_id === order.id)
          .map((l: any) => l.amount_fils),
      ),
      prior = priorRefunded[vendorId] || 0,
      commission =
        proportionalCumulative(
          snap.commission_fils,
          prior + amount,
          snap.gross_fils,
        ) -
        proportionalCumulative(snap.commission_fils, prior, snap.gross_fils),
      net = amount - commission;
    if (net)
      lines.push({
        account: direct ? "restaurant_net_memo" : "vendor_payable",
        vendorId,
        debit: net,
        credit: 0,
      });
    if (commission)
      lines.push({
        account: "venue_commission",
        vendorId,
        debit: commission,
        credit: 0,
      });
    vendors.push({
      id: vendorId,
      gross_fils: amount,
      commission_fils: commission,
      net_fils: net,
    });
  }
  if (refund.allocations.service_fee_fils)
    lines.push({
      account: "venue_service_fee",
      debit: refund.allocations.service_fee_fils,
      credit: 0,
    });
  assertBalanced(lines);
  return { vendors, lines };
}
