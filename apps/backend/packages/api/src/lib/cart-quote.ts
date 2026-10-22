import type { Knex } from "knex";
import { accessDb } from "./staff-session";
import { payloadHash } from "./canonical-json";
import type { MedusaContainer } from "@medusajs/framework/types";
import { foodCatalog } from "./food-catalog";
import { priceFoodSelection } from "./menu-schema";
import type { CartLine } from "./cart-schema";
import { sumMoney } from "../modules/hall-ordering/finance";
import { restaurantBasketIssue } from "./restaurant-basket";
import { restaurantPaymentConfiguration } from "./payments/restaurant-configuration";
import type {
  CartQuotedLine as QuotedLine,
  CartQuote,
} from "../modules/hall-ordering/types";
export async function quoteCart(
  container: MedusaContainer,
  cart: any,
  token: string,
  connection?: Knex,
): Promise<CartQuote> {
  const catalog = await foodCatalog(container, token, connection),
    lines: QuotedLine[] = [];
  const issues: string[] = catalog.ordering_open ? [] : ["VENUE_CLOSED"];
  for (const raw of cart.items as CartLine[]) {
    const item = catalog.items.find((i) => i.id === raw.item_id),
      vendor = item && catalog.vendors.find((v) => v.id === item.vendor_id),
      previous = cart.quote?.lines?.find((l: any) => l.line_id === raw.line_id);
    const lineIssues: string[] = [];
    if (!item || !item.available) lineIssues.push("ITEM_UNAVAILABLE");
    if (!vendor?.accepting_orders) lineIssues.push("VENDOR_UNAVAILABLE");
    let priced: {
      unit_fils: number;
      subtotal_fils: number;
      vat_fils: number;
      total_fils: number;
    } = {
      unit_fils: previous?.unit_fils || 0,
      subtotal_fils: previous?.subtotal_fils || 0,
      vat_fils: previous?.vat_fils || 0,
      total_fils: previous?.total_fils || 0,
    };
    if (item)
      try {
        priced = priceFoodSelection(
          { ...item, active: true, available: true },
          raw.selected,
          raw.quantity,
        );
      } catch (error) {
        lineIssues.push((error as Error).message);
      }
    const modifiers = item
      ? item.modifiers.flatMap((g: any) =>
          g.options
            .filter((o: any) => (raw.selected[g.id] || []).includes(o.id))
            .map((o: any) => ({
              name: o.name,
              name_ar: o.name_ar,
              price_fils: o.price_fils,
            })),
        )
      : previous?.modifiers || [];
    lines.push({
      ...raw,
      vendor_id: item?.vendor_id || previous?.vendor_id || "",
      name: item?.name || previous?.name || "Unavailable item",
      name_ar: item?.name_ar || previous?.name_ar || "منتج غير متاح",
      ...priced,
      item_version: item?.version || previous?.item_version || 0,
      image: item?.image || previous?.image || null,
      modifiers,
      issues: lineIssues,
    });
  }
  const vendors = [...new Set(lines.map((l) => l.vendor_id))]
    .filter(Boolean)
    .map((id) => {
      const v = catalog.vendors.find((v) => v.id === id),
        items = lines.filter((l) => l.vendor_id === id);
      return {
        id,
        name: v?.name || "Unavailable kitchen",
        name_ar: v?.name_ar || "مطعم غير متاح",
        prep_minutes: v?.prep_minutes || 0,
        table_delivery: !!v?.table_delivery,
        pickup: !!v?.pickup,
        total_fils: sumMoney(items.map((l) => l.total_fils)),
        line_ids: items.map((l) => l.line_id),
      };
    });
  const restaurantIssue = restaurantBasketIssue(lines);
  if (restaurantIssue) issues.push(restaurantIssue);
  const fulfillment_options = (["table_delivery", "pickup"] as const).filter(
    (mode) => vendors.every((v) => v[mode]),
  );
  if (lines.length && !fulfillment_options.includes(cart.fulfillment))
    issues.push("FULFILLMENT_UNAVAILABLE");
  const configuration = await restaurantPaymentConfiguration(
    connection || accessDb(container), cart.venue_id,
    vendors.length === 1 ? vendors[0].id : null,
  );
  const cashier = vendors.length === 1 && catalog.vendors.find(v => v.id === vendors[0].id)?.payment_method === "cashier";
  const settings = cashier ? null : configuration?.settings;
  const fee = priceFoodSelection(
    {
      price_fils: settings?.service_fee_fils || 0,
      vat_bps: settings?.service_fee_vat_bps || 0,
      price_includes_vat: settings?.service_fee_includes_vat ?? true,
      active: true,
      available: true,
      modifiers: [],
    },
    {},
    1,
  );
  const subtotal_fils = sumMoney(lines.map((l) => l.subtotal_fils)),
    vat_fils = sumMoney(lines.map((l) => l.vat_fils)),
    service_fee_fils = lines.length ? fee.total_fils : 0,
    total_fils = sumMoney([subtotal_fils, vat_fils, service_fee_fils]);
  if (total_fils > 100000000) issues.push("ORDER_LIMIT_EXCEEDED");
  const snapshot = {
    currency: "AED",
    payment_method: cashier ? "cashier" as const : "online" as const,
    payment_configuration_id: cashier ? null : configuration?.id || null,
    service_fee_vat_fils: lines.length ? fee.vat_fils : 0,
    policy: settings
      ? {
          version: settings.terms_version,
          terms_en: settings.terms_en,
          terms_ar: settings.terms_ar,
          refund_en: settings.refund_en,
          refund_ar: settings.refund_ar,
          privacy_en: settings.privacy_en,
          privacy_ar: settings.privacy_ar,
          merchant: settings.merchant_legal_name,
          support_email: settings.merchant_support_email,
        }
      : null,
    lines,
    vendors,
    subtotal_fils,
    vat_fils,
    service_fee_fils,
    total_fils,
    fulfillment: cart.fulfillment,
    fulfillment_options,
    issues,
    valid: issues.length === 0 && lines.every((l) => !l.issues.length),
    eta_difference:
      vendors.length > 1 &&
      Math.max(...vendors.map((v) => v.prep_minutes)) -
        Math.min(...vendors.map((v) => v.prep_minutes)) >=
        10,
  };
  const quote_hash = payloadHash(snapshot);
  return {
    ...snapshot,
    quote_hash,
    changed: !!cart.quote?.quote_hash && cart.quote.quote_hash !== quote_hash,
  };
}
