import { model } from "@medusajs/framework/utils";
const HallCommand = model.define("hall_command", {
  id: model.id().primaryKey(),
  venue_id: model.text(),
  actor_id: model.text(),
  command_key: model.text(),
  request_hash: model.text(),
  result: model.json(),
});
export default HallCommand;
