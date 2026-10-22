import "server-only";
import type { PublicCatalog } from "../../lib/guest-client";

type Branding = {
  slug: string; name: string; cuisine: string; accent: string; layout: string;
  sourceUrl: string; sourceBranch: string; area?: string; menuCoverage?: string;
  items: { name: string; category: string; priceFils: number | null }[];
};

// Editorial assets enhance a vendor; they must not determine whether it exists.
// Preserve imported URLs; new vendors use their stable backend ID as a slug.
export async function loadHallCatalog(
  venueId: string, prefix: string, branding: Branding[],
  slug?: string, summary = false,
) {
  const brandById = new Map(branding.map((brand) => [`${prefix}${brand.slug}`, brand]));
  const vendorId = slug && (branding.some((brand) => brand.slug === slug) ? `${prefix}${slug}` : slug);
  const query = new URLSearchParams();
  if (vendorId) query.set("vendor_id", vendorId);
  if (summary) query.set("summary", "true");
  const response = await fetch(
    `${process.env.HALL_API_URL || "http://127.0.0.1:29100"}/hall/catalog/${venueId}?${query}`,
    { cache: "no-store", signal: AbortSignal.timeout(15000) },
  );
  if (!response.ok) {
    if (response.status === 400 && slug) return [];
    throw new Error("The restaurant menus are temporarily unavailable. Please retry.");
  }
  const catalog = await response.json() as Omit<PublicCatalog, "table">;
  const categories = new Map(catalog.categories.map((category) => [category.id, category.name]));
  return catalog.vendors.map((vendor) => {
    const brand = brandById.get(vendor.id);
    return {
      slug: brand?.slug ?? vendor.id,
      name: vendor.name, cuisine: vendor.cuisine,
      accent: vendor.accent_color ?? "",
      layout: vendor.theme ?? "fresh",
      cover: vendor.cover,
      area: brand?.area,
      sourceUrl: brand?.sourceUrl ?? "",
      sourceBranch: brand ? [brand.sourceBranch, brand.menuCoverage].filter(Boolean).join(". ") : "Restaurant-managed menu",
      acceptingOrders: vendor.accepting_orders,
      paymentMethod: vendor.payment_method,
      approved: vendor.review_status === "approved",
      logo: vendor.logo,
      items: summary ? [] : [
        ...catalog.items.filter((item) => item.vendor_id === vendor.id).map((item) => ({
          id: item.id, name: item.name,
          category: categories.get(item.category_id) ?? "Menu",
          priceFils: item.price_fils + (item.price_includes_vat ? 0 : Math.round(item.price_fils * item.vat_bps / 10000)),
          available: item.available, image: item.image,
        })),
        ...(catalog.references ?? []).filter((item) => item.vendor_id === vendor.id).map((item) => ({
          name: item.name, category: item.category, priceFils: null,
          available: false, image: null,
        })),
      ],
    };
  });
}
