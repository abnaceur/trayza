import type { ExecArgs } from "@medusajs/framework/types";
import { enableDevelopmentOrdering } from "../workflows/enable-development-ordering";
export default async function run({ container }: ExecArgs) {
  const { result } = await enableDevelopmentOrdering(container).run({ input: undefined, throwOnError: true });
  for (const hall of result)
    console.log(`${hall.venue_id}: ${hall.items} priced items enabled for mock ordering. http://127.0.0.1:3100/q/${hall.token}`);
}
