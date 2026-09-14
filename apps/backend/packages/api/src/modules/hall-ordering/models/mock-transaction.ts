import { model } from "@medusajs/framework/utils";
const HallMockTransaction = model.define("hall_mock_transaction", {
  id: model.id().primaryKey(),
  attempt_id: model.text(),
  external_id: model.text(),
  status: model
    .enum(["pending", "captured", "failed", "cancelled"])
    .default("pending"),
  amount_fils: model.number(),
  currency: model.text().default("AED"),
});
export default HallMockTransaction;
