import type { Knex } from "knex";
import { MedusaError } from "@medusajs/framework/utils";
import { isOpenAt } from "./venue-schema";
export async function qrContext(db: Knex | Knex.Transaction, token: string) {
  const unavailable = () =>
    new MedusaError(MedusaError.Types.NOT_FOUND, "QR_UNAVAILABLE");
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw unavailable();
  const qr = await db("hall_qr_code")
    .where({ token })
    .whereNull("revoked_at")
    .whereNull("deleted_at")
    .where((q) =>
      q.whereNull("expires_at").orWhere("expires_at", ">", new Date()),
    )
    .first();
  if (!qr) throw unavailable();
  const table = await db("hall_table")
    .where({ id: qr.table_id, venue_id: qr.venue_id, active: true })
    .whereNull("deleted_at")
    .first();
  const zone =
    table &&
    (await db("hall_seating_zone")
      .where({ id: table.zone_id, venue_id: qr.venue_id, active: true })
      .whereNull("deleted_at")
      .first());
  const venue = await db("hall_venue")
    .where({ id: qr.venue_id, active: true })
    .whereNull("deleted_at")
    .first();
  if (!table || !zone || !venue) throw unavailable();
  const profile = await db("hall_venue_profile")
    .where({ venue_id: venue.id })
    .whereNull("deleted_at")
    .first();
  return {
    qr,
    table,
    zone,
    venue,
    profile,
    ordering_open:
      (profile?.ordering_open ?? true) && isOpenAt(profile?.hours || {}),
  };
}
