import { model } from "@medusajs/framework/utils";
export default model.define("hall_ledger_entry", {
  id: model.id().primaryKey(),
  journal_id: model.text(),
  venue_id: model.text(),
  vendor_id: model.text().nullable(),
  account: model.enum([
    "provider_receivable",
    "vendor_payable",
    "venue_commission",
    "venue_service_fee",
    "provider_fee_expense",
    "restaurant_provider_memo",
    "restaurant_net_memo",
    "restaurant_cashier_memo",
    "restaurant_cashier_net_memo",
  ]),
  debit_fils: model.number().default(0),
  credit_fils: model.number().default(0),
});
