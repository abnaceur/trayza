/** Deployment capacity policy, separate from the customer's basket limit.
 * Unset/zero means no artificial pilot cap. Invalid configuration fails closed. */
export function provisioningLimit(name: "HALL_MAX_ACTIVE_VENUES" | "HALL_MAX_VENDORS_PER_VENUE", env = process.env): number {
  const raw = env[name];
  if (raw === undefined || raw === "0") return Infinity;
  if (!/^[1-9]\d*$/.test(raw) || !Number.isSafeInteger(Number(raw)))
    throw new Error(`Invalid ${name}: expected a non-negative integer`);
  return Number(raw);
}
