/** Vendor IDs must come from the server catalog/quote, never the guest payload. */
export function restaurantBasketIssue(
  lines: readonly { vendor_id: string }[],
): string | null {
  const vendors = new Set(lines.map((line) => line.vendor_id).filter(Boolean));
  return vendors.size > 1 ? "SINGLE_RESTAURANT_REQUIRED" : null;
}
