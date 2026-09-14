export type {
  PublicCatalog,
  PublicFoodItem,
  PublicVendor,
  GuestCartView,
  CartInputLine,
  CartQuote,
  FulfillmentMode,
} from "../../backend/packages/api/src/modules/hall-ordering/types";
export class GuestError extends Error {
  constructor(
    public code: string,
    public status: number,
  ) {
    super(code);
  }
}
export async function guestCall<T>(
  operation:
    | "cart"
    | "menu"
    | "track"
    | "order-access"
    | "checkout"
    | "payment"
    | "reorder",
  data: Record<string, unknown>,
): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api/guest/${operation}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new GuestError("TEMPORARILY_UNAVAILABLE", 503);
  }
  const body = await r.json();
  if (!r.ok)
    throw new GuestError(body.code || "TEMPORARILY_UNAVAILABLE", r.status);
  return body;
}
const messages: Record<string, [string, string]> = {
  PAYMENT_PROVIDER_NOT_CONFIGURED: [
    "Online payment is paused. Please ask venue staff for help.",
    "الدفع الإلكتروني متوقف مؤقتاً. يرجى طلب المساعدة من موظفي القاعة.",
  ],
  QR_UNAVAILABLE: [
    "This QR code is unavailable. Ask venue staff for the current table code.",
    "رمز الطاولة غير متاح. اطلب الرمز الحالي من موظفي القاعة.",
  ],
  CART_CHANGED_REFRESH: [
    "Your basket changed in another tab. Review the refreshed basket before trying again.",
    "تغيرت سلتك في نافذة أخرى. راجع السلة المحدّثة قبل المحاولة مجدداً.",
  ],
  PRICE_CHANGED_REVIEW: [
    "A price changed. Review the updated total before continuing.",
    "تغير أحد الأسعار. راجع الإجمالي المحدّث قبل المتابعة.",
  ],
  ITEM_UNAVAILABLE: [
    "An item is no longer available. Please review your basket.",
    "أحد المنتجات لم يعد متاحاً. يرجى مراجعة سلتك.",
  ],
  VENDOR_UNAVAILABLE: [
    "A kitchen has paused new orders. Try another kitchen or check with venue staff.",
    "أوقف أحد المطاعم استقبال الطلبات. جرّب مطعماً آخر أو اسأل موظفي القاعة.",
  ],
  VENUE_CLOSED: [
    "Ordering is currently paused at this venue.",
    "الطلب متوقف حالياً في هذه القاعة.",
  ],
  MODIFIER_SELECTION_REQUIRED: [
    "Choose the required options for this item.",
    "اختر الخيارات المطلوبة لهذا المنتج.",
  ],
  MODIFIER_UNAVAILABLE: [
    "An option is no longer available. Please choose again.",
    "أحد الخيارات لم يعد متاحاً. يرجى الاختيار مجدداً.",
  ],
  FULFILLMENT_UNAVAILABLE: [
    "These kitchens do not share this delivery or pickup option. Review the items in your basket.",
    "لا تشترك هذه المطاعم في خيار التوصيل أو الاستلام المحدد. راجع منتجات سلتك.",
  ],
  CART_NOT_ORDERABLE: [
    "Your basket needs attention before checkout.",
    "تحتاج سلتك إلى المراجعة قبل إتمام الطلب.",
  ],
  TOO_MANY_VENDORS: [
    "Order from one restaurant at a time. Finish or clear your basket to change restaurants.",
    "اطلب من مطعم واحد في كل مرة. أكمل طلبك أو أفرغ السلة لتغيير المطعم.",
  ],
  SINGLE_RESTAURANT_REQUIRED: [
    "Order from one restaurant at a time. Finish or clear your basket to change restaurants.",
    "اطلب من مطعم واحد في كل مرة. أكمل طلبك أو أفرغ السلة لتغيير المطعم.",
  ],
  GUEST_SESSION_REQUIRED: [
    "Your visit expired. Refresh to start a new basket.",
    "انتهت جلستك. حدّث الصفحة لبدء سلة جديدة.",
  ],
  PAYMENT_IN_PROGRESS: [
    "A payment is already in progress for this basket.",
    "توجد عملية دفع قيد التنفيذ لهذه السلة.",
  ],
  TRY_AGAIN_LATER: [
    "Please wait a moment before trying again.",
    "يرجى الانتظار قليلاً قبل المحاولة مجدداً.",
  ],
};
export function guestError(code: string, ar: boolean) {
  return (messages[code] || [
    "We couldn’t connect. Your saved basket will be restored when you retry.",
    "تعذر الاتصال. ستتم استعادة سلتك المحفوظة عند المحاولة مجدداً.",
  ])[ar ? 1 : 0];
}
