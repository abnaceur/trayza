import { model } from "@medusajs/framework/utils";
const HallOrderCommand = model.define("hall_order_command", {
  id: model.id().primaryKey(),
  scope_id: model.text(),
  command_key: model.text(),
  request_hash: model.text(),
  result: model.json(),
});
export default HallOrderCommand;
