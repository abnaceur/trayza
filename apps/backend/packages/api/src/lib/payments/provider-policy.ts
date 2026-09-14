import type { Knex } from "knex";
export const defaultProviderPolicy = {
  allowed_providers: ["tap"],
  default_provider: "tap",
  vendor_setup_enabled: false,
  version: 0,
};
export async function providerPolicy(db: Knex, venueId: string) {
  return (
    (await db("hall_payment_policy")
      .where({ venue_id: venueId })
      .whereNull("deleted_at")
      .first()) || defaultProviderPolicy
  );
}
export function providerAllowed(
  policy: { allowed_providers: string[] },
  provider: string,
) {
  return provider === "mock"
    ? process.env.NODE_ENV !== "production"
    : policy.allowed_providers.includes(provider);
}
