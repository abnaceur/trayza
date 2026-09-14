import type { Knex } from "knex";
export async function orderDestinations(
  db: Knex | Knex.Transaction,
  ids: string[],
) {
  if (!ids.length) return new Map<string, any>();
  const rows = await db("hall_order_correction")
    .whereIn("master_id", ids)
    .distinctOn("master_id")
    .orderBy("master_id")
    .orderBy("created_at", "desc")
    .orderBy("id", "desc");
  return new Map<string, any>(rows.map((r) => [r.master_id, r]));
}
