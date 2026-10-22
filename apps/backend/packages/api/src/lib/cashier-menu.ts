import { payloadHash } from "./canonical-json";
/** Authorization covers the published, priced menu; unresolved imports remain unavailable.
 * Prices, required options and menu membership changes require a fresh cashier authorization. */
export function cashierMenuHash(items: any[]) {
  return payloadHash(
    items
      .filter((i) => i.active !== false && !i.deleted_at)
      .map((i) => ({
        id: i.id,
        vendor_id: i.vendor_id,
        category_id: i.category_id,
        name: i.name,
        name_ar: i.name_ar,
        price_fils: i.price_fils,
        vat_bps: i.vat_bps,
        price_includes_vat: i.price_includes_vat,
        modifiers: i.modifiers.map((g: any) => ({
          ...g,
          options: g.options.map(({ available, ...o }: any) => o),
        })),
      }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  );
}
export function cashierAuthorized(profile: any, items: any[]) {
  return (
    profile?.checkout_mode === "cashier" &&
    !!profile.cashier_menu_hash &&
    profile.cashier_menu_hash ===
      cashierMenuHash(items.filter((i) => i.vendor_id === profile.vendor_id))
  );
}
