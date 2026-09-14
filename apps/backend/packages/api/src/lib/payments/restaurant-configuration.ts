import type { Knex } from "knex";

/** Never fall back from a restaurant to a different live merchant account. */
export async function restaurantPaymentConfiguration(
  db: Knex,
  venueId: string,
  vendorId: string | null,
) {
  if (vendorId) {
    const restaurant = await db("hall_payment_configuration")
      .where({ venue_id: venueId, vendor_id: vendorId, active: true })
      .whereNull("deleted_at")
      .first();
    if (restaurant) return restaurant;
  }
  // Preserve local training only; legacy real hall collection is not a fallback.
  return db("hall_payment_configuration")
    .where({ venue_id: venueId, active: true, provider: "mock", mode: "test" })
    .whereNull("vendor_id")
    .whereNull("deleted_at")
    .first();
}
