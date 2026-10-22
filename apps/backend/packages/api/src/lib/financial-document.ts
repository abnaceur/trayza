/** Render-only projection. Never changes the paid snapshot or books VAT. */
export function financialDocument(
  order: any,
  attempt: any,
  mode: string | null,
  journals: any[],
  refunds: any[],
) {
  const s = attempt.snapshot.payment?.settings,
    tax =
      mode === "live" &&
      attempt.provider !== "mock" &&
      ((s?.invoice_mode === "venue_simplified_tax_invoice" && s.merchant_of_record === "venue") ||
        (s?.invoice_mode === "restaurant_simplified_tax_invoice" && s.merchant_of_record === "restaurant" && order.quote.vendors.length === 1)) &&
      s.invoice_model_approved &&
      s.merchant_address &&
      /^\d{15}$/.test(s.merchant_trn) &&
      order.amount_fils <= 1000000;
  return {
    kind: order.payment_status === "unpaid" ? "order_summary" : tax ? "tax_invoice" : "receipt",
    number: `${order.payment_status === "unpaid" ? "ORDER" : tax ? "INV" : "RCPT"}-${order.number}`,
    supplier: s?.merchant_legal_name || attempt.snapshot.venue.name,
    address: s?.merchant_address || "",
    trn: s?.merchant_trn || "",
    support_email: s?.merchant_support_email || "",
    issued_at: order.paid_at || order.created_at,
    vat_fils: order.quote.vat_fils + (order.quote.service_fee_vat_fils || 0),
    credits: journals.map((j) => ({
      number: `CN-${j.refund_id}`,
      issued_at: j.occurred_at,
      amount_fils: j.amount_fils,
      vat_fils:
        (j.metadata.vendors || []).reduce(
          (n: number, v: any) => n + (v.vat_fils || 0),
          0,
        ) + (j.metadata.service_fee_vat_fils || 0),
      reason:
        refunds.find((r) => r.id === j.refund_id)?.reason || "Order adjustment",
    })),
  };
}
