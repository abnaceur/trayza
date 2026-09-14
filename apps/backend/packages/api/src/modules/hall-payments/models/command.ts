import { model } from "@medusajs/framework/utils";
const HallPaymentCommand = model.define("hall_payment_command", {
  id: model.id().primaryKey(),
  venue_id: model.text(),
  command_key: model.text(),
  request_hash: model.text(),
  result: model.json(),
});
export default HallPaymentCommand;
