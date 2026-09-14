import { test } from "node:test";
import assert from "node:assert/strict";
import { financialDocument } from "../../apps/backend/packages/api/src/lib/financial-document.ts";
test("restaurant invoice requires approved matching merchant scope and live payment", () => {
  const order = { number: "1", amount_fils: 4200, quote: { vendors: [{id: "a"}], vat_fils: 200 } };
  const settings = { invoice_mode: "restaurant_simplified_tax_invoice", merchant_of_record: "restaurant", invoice_model_approved: true, merchant_address: "Fixture address", merchant_trn: "123456789012345", merchant_legal_name: "Fixture restaurant" };
  const attempt = { provider: "tap", snapshot: { payment: { settings }, venue: {name: "Mall"} } };
  assert.equal(financialDocument(order, attempt, "live", [], []).kind, "tax_invoice");
  assert.equal(financialDocument(order, attempt, "test", [], []).kind, "receipt");
  settings.merchant_of_record = "venue";
  assert.equal(financialDocument(order, attempt, "live", [], []).kind, "receipt");
});
