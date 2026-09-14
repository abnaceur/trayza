import { model } from "@medusajs/framework/utils";
const HallCartCommand = model.define("hall_cart_command", {
  id: model.id().primaryKey(),
  cart_id: model.text(),
  command_key: model.text(),
  request_hash: model.text(),
  result: model.json(),
});
export default HallCartCommand;
