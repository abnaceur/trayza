import assert from "node:assert/strict";
import { capturePosting, refundPosting } from "../../src/lib/ledger-math";

const quote = { vendors: [{ id: "restaurant", total_fils: 4200 }], lines: [{ vendor_id: "restaurant", vat_fils: 200 }], total_fils: 4200, service_fee_fils: 0 };
const settings = { merchant_of_record: "restaurant", settlement_mode: "restaurant", commission_bps: 0, commission_fixed_fils: 0 };
test("direct merchant sales and refunds never create mall liabilities", () => {
  const capture = capturePosting(quote, settings);
  assert.equal(capture.collection_model, "restaurant_direct");
  assert.deepEqual(capture.lines.map(l => l.account), ["restaurant_provider_memo", "restaurant_net_memo"]);
  const refund = refundPosting(capture, { amount_fils: 4200, allocations: { service_fee_fils: 0, lines: [{ vendor_order_id: "vo", amount_fils: 4200 }] } }, [{ id: "vo", vendor_id: "restaurant" }], {});
  for (const line of capture.lines) {
    const reversal = refund.lines.find(l => l.account === line.account)!;
    assert.equal(reversal.debit, line.credit);
    assert.equal(reversal.credit, line.debit);
  }
});
test("historical venue collections retain their original accounts", () => {
  const capture = capturePosting(quote, { commission_bps: 1000, commission_fixed_fils: 0 });
  assert.equal(capture.collection_model, "venue");
  assert.equal(capture.lines[0].account, "provider_receivable");
  assert.equal(capture.vendors[0].net_fils, 3780);
});
test("direct restaurant accounting rejects platform commissions and mixed vendors", () => {
  assert.throws(() => capturePosting(quote, { ...settings, commission_bps: 1 }), /INVALID_RESTAURANT_ACCOUNTING/);
  assert.throws(() => capturePosting({ ...quote, vendors: [...quote.vendors, ...quote.vendors] }, settings), /INVALID_RESTAURANT_ACCOUNTING/);
});
