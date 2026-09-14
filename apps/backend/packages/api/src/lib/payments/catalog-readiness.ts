type Configuration = { vendor_id: string | null; provider: string; mode: string };
/** Public availability must agree with checkout's merchant selection. */
export function restaurantPaymentReady(configurations: Configuration[], vendorId: string, environment: string | undefined, mockEnabled: boolean) {
  const mockAllowed = environment === "test" || (environment !== "production" && mockEnabled);
  const own = configurations.find(c => c.vendor_id === vendorId);
  if (own) return own.provider === "mock" ? mockAllowed && own.mode === "test" : own.provider === "tap" && (environment !== "production" || own.mode === "live");
  if (!mockAllowed) return false;
  // An explicitly configured venue must not silently fall back to an unrelated merchant.
  return configurations.length === 0 || configurations.some(c => !c.vendor_id && c.provider === "mock" && c.mode === "test");
}
