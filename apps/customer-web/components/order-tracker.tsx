"use client";
import { useHallLanguage } from "./use-hall-language";
import { useEffect, useRef, useState } from "react";
import { Button, Badge, Card, Money, Dialog } from "@hall/ui";
import { guestCall, GuestError } from "../lib/guest-client";
import { stateLabel } from "../lib/operations-client";
export default function OrderTracker({ id }: { id: string }) {
  const [ar, setAr] = useHallLanguage(),
    [token, setToken] = useState(""),
    [data, setData] = useState<any>(null),
    [error, setError] = useState(""),
    [notifications, setNotifications] = useState(false),
    [replaceBasket, setReplaceBasket] = useState(false),
    [reordering, setReordering] = useState(false),
    [reorderRestaurants, setReorderRestaurants] = useState<{id: string; name: string; name_ar: string}[]>([]),
    [reorderRestaurant, setReorderRestaurant] = useState<string | undefined>(),
    [readyNotice, setReadyNotice] = useState<
      { name: string; name_ar: string }[]
    >([]);
  const known = useRef<Set<string> | null>(null),
    busy = useRef(false),
    reorderKey = useRef(""),
    t = (en: string, arabic: string) => (ar ? arabic : en);
  useEffect(() => {
    try {
      setAr(localStorage.getItem("hall-language") === "ar");
      const fragment = new URLSearchParams(location.hash.slice(1)),
        value =
          fragment.get("token") ||
          sessionStorage.getItem(`hall-tracking:${id}`) ||
          "";
      if (/^[A-Za-z0-9_-]{43}$/.test(value)) {
        sessionStorage.setItem(`hall-tracking:${id}`, value);
        setToken(value);
        history.replaceState(null, "", location.pathname);
      } else setError("TRACKING_UNAVAILABLE");
    } catch {
      setError("TRACKING_UNAVAILABLE");
    }
  }, [id]);
  useEffect(() => {
    document.documentElement.lang = ar ? "ar" : "en";
    document.documentElement.dir = ar ? "rtl" : "ltr";
  }, [ar]);
  const refresh = async () => {
    if (!token || busy.current) return;
    busy.current = true;
    try {
      const next = await guestCall<any>("track", {
        master_id: id,
        tracking_token: token,
      });
      const ready = next.order.vendors.filter((v: any) =>
          [
            "READY",
            "OUT_FOR_TABLE_DELIVERY",
            "DELIVERED",
            "COLLECTED",
          ].includes(v.status),
        ),
        fresh = ready.filter(
          (v: any) => known.current && !known.current.has(v.id),
        );
      if (fresh.length) {
        const text = fresh
          .map((v: any) => (ar ? v.name_ar : v.name))
          .join(" · ");
        setReadyNotice(
          fresh.map((v: any) => ({ name: v.name, name_ar: v.name_ar })),
        );
        if (
          next.order.browser_updates !== false &&
          notifications &&
          "Notification" in window &&
          Notification.permission === "granted"
        ) {
          const registration = await navigator.serviceWorker?.getRegistration();
          if (registration)
            void registration
              .showNotification(t("Your food is ready", "طعامك جاهز"), {
                body: text,
                tag: `hall-ready-${id}`,
              })
              .catch(() => {});
        }
      }
      known.current = new Set(ready.map((v: any) => v.id));
      setData(next);
      setError("");
    } catch (e) {
      setError(e instanceof GuestError ? e.code : "TEMPORARILY_UNAVAILABLE");
      if (e instanceof GuestError && e.status < 500) {
        setData(null);
        try {
          sessionStorage.removeItem(`hall-tracking:${id}`);
        } catch {}
      }
    } finally {
      busy.current = false;
    }
  };
  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 5000);
    window.addEventListener("online", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", refresh);
    };
  }, [token, ar, notifications]);
  const reorderItems = async (replace = false, vendorId = reorderRestaurant) => {
    if (reordering) return;
    setReordering(true);
    try {
      if (!reorderKey.current) reorderKey.current = crypto.randomUUID();
      const result = await guestCall<any>("reorder", {
        master_id: id,
        tracking_token: token,
        key: reorderKey.current,
        replace_existing: replace,
        ...(vendorId ? { vendor_id: vendorId } : {}),
      });
      if (result.needs_restaurant_selection) {
        setReorderRestaurants(result.restaurants);
        return;
      }
      setReorderRestaurants([]);
      if (result.needs_confirmation) {
        setReplaceBasket(true);
        return;
      }
      sessionStorage.setItem("hall-reorder-notice", String(result.skipped));
      location.assign(result.url);
    } catch (e) {
      setError(e instanceof GuestError ? e.code : "TEMPORARILY_UNAVAILABLE");
    } finally {
      setReordering(false);
    }
  };
  const order = data?.order;
  return (
    <main
      id="main"
      tabIndex={-1}
      className="ops-workspace order-tracker"
      dir={ar ? "rtl" : "ltr"}
      lang={ar ? "ar" : "en"}
    >
      <header className="ops-header">
        <a href="/" className="wordmark">
          Trayza
          <span>
            {t("Every kitchen. One table.", "كل المطاعم. طاولة واحدة.")}
          </span>
        </a>
        <Button variant="ghost" onClick={() => setAr(!ar)}>
          {ar ? "English" : "العربية"}
        </Button>
      </header>
      {!order && <h1>{t("Your order", "طلبك")}</h1>}
      {error && (
        <p role="alert" className="ui-banner">
          {error === "TRACKING_UNAVAILABLE"
            ? t(
                "This order link has expired or is unavailable. Ask venue staff for help.",
                "انتهت صلاحية رابط الطلب أو أنه غير متاح. اطلب المساعدة من موظفي القاعة.",
              )
            : t(
                "Connection interrupted. The last confirmed status is shown.",
                "انقطع الاتصال. نعرض آخر حالة مؤكدة.",
              )}
          <Button variant="ghost" onClick={() => void refresh()}>
            {t("Try again", "حاول مجدداً")}
          </Button>
        </p>
      )}
      {!order && !error && (
        <p role="status">{t("Finding your order…", "جارٍ البحث عن طلبك…")}</p>
      )}
      {order && (
        <>
          <section className="tracking-intro">
            <p className="eyebrow">
              {ar ? order.venue_name_ar : order.venue_name}
            </p>
            <h1>
              {t(
                "A little patience. A lot of flavour.",
                "قليل من الانتظار. كثير من النكهة.",
              )}
            </h1>
            <p>
              {t("Order", "طلب")} <strong>#{order.number}</strong> ·{" "}
              {order.fulfillment === "pickup"
                ? t("Counter pickup", "استلام من المطعم")
                : ar
                  ? order.table_label_ar
                  : order.table_label}
            </p>
            <Badge tone="success">{stateLabel(order.status, ar)}</Badge>
            {order.payment_method === "cashier" && <p className="cashier-notice">{order.payment_status === "paid" ? t("Payment received at the cashier. Thank you!", "تم استلام الدفع عند الكاشير. شكراً لك!") : ["CANCELLED", "REJECTED"].includes(order.status) ? t("Order cancelled. No payment was collected.", "تم إلغاء الطلب. لم يتم تحصيل أي مبلغ.") : t("Your order has been sent to the kitchen. Please pay at the cashier.", "تم إرسال طلبك إلى المطبخ. يرجى الدفع عند الكاشير.")}</p>}
            {order.demo && (
              <p className="ui-banner">
                {t(
                  "Training order — no real payment was taken.",
                  "طلب تدريبي — لم يتم تحصيل مبلغ حقيقي.",
                )}
              </p>
            )}
          </section>
          <p role="status" className="tracking-ready">
            {readyNotice.length > 0 &&
              t(
                `${readyNotice.map((v) => v.name).join(" · ")} is ready.`,
                `${readyNotice.map((v) => v.name_ar).join(" · ")} جاهز.`,
              )}
          </p>
          <div className="tracking-actions">
            {order.browser_updates !== false && (
              <Button
                variant="secondary"
                onClick={async () => {
                  if ("Notification" in window) {
                    const result = await Notification.requestPermission();
                    setNotifications(result === "granted");
                  }
                }}
              >
                {notifications
                  ? t("Ready alerts enabled", "تنبيهات الجاهزية مفعّلة")
                  : t("Enable ready alerts", "تفعيل تنبيهات الجاهزية")}
              </Button>
            )}
            <Button variant="ghost" onClick={() => window.print()}>
              {order.payment_status === "unpaid" ? t("Print order summary", "طباعة ملخص الطلب") : t("Print receipt", "طباعة الإيصال")}
            </Button>
          </div>
          <div className="tracking-kitchens">
            {order.vendors.map((v: any) => (
              <Card key={v.id}>
                <header className="table-card-heading">
                  <h2>{ar ? v.name_ar : v.name}</h2>
                  <Badge
                    tone={
                      ["READY", "DELIVERED", "COLLECTED"].includes(v.status)
                        ? "success"
                        : "warning"
                    }
                  >
                    {stateLabel(v.status, ar)}
                  </Badge>
                </header>
                <p>
                  {t(
                    `Estimated preparation: ${v.prep_minutes} min`,
                    `وقت التحضير المقدر: ${v.prep_minutes} دقيقة`,
                  )}
                </p>
                {order.fulfillment === "pickup" && (
                  <p>{ar ? v.pickup_instructions_ar : v.pickup_instructions}</p>
                )}
                <ol
                  className="tracking-steps"
                  aria-label={t("Kitchen progress", "تقدم الطلب")}
                >
                  {[
                    "NEW",
                    "ACCEPTED",
                    "PREPARING",
                    "READY",
                    order.fulfillment === "pickup" ? "COLLECTED" : "DELIVERED",
                  ].map((s, i) => {
                    const index = [
                      "NEW",
                      "ACCEPTED",
                      "PREPARING",
                      "READY",
                      "OUT_FOR_TABLE_DELIVERY",
                      order.fulfillment === "pickup"
                        ? "COLLECTED"
                        : "DELIVERED",
                    ].indexOf(v.status);
                    return (
                      <li
                        key={s}
                        className={index >= (i === 4 ? 5 : i) ? "reached" : ""}
                      >
                        {stateLabel(s, ar)}
                      </li>
                    );
                  })}
                </ol>
                <ul className="tracking-lines">
                  {v.lines.map((l: any) => (
                    <li key={l.line_id}>
                      <span>
                        {l.quantity} × {ar ? l.name_ar : l.name}
                        <small>
                          {l.modifiers
                            .map((m: any) => (ar ? m.name_ar : m.name))
                            .join(" · ")}
                        </small>
                      </span>
                      <Money amount={l.total_fils} locale={ar ? "ar" : "en"} />
                    </li>
                  ))}
                </ul>
                {v.refunded_fils > 0 && (
                  <p>
                    {t("Refunded", "المبلغ المسترد")}:{" "}
                    <Money amount={v.refunded_fils} locale={ar ? "ar" : "en"} />
                  </p>
                )}
              </Card>
            ))}
          </div>
          <Card className="tracking-receipt">
            <h2>
              {order.document?.kind === "order_summary" ? t("Order summary · Payment due", "ملخص الطلب · بانتظار الدفع") : order.document?.kind === "tax_invoice"
                ? t("Tax invoice", "فاتورة ضريبية")
                : t("Payment receipt", "إيصال الدفع")}
            </h2>
            {order.document && (
              <>
                <p>{order.document.number}</p>
                <p>
                  {order.document.supplier}
                  <br />
                  {order.document.address}
                </p>
                {order.document.trn && (
                  <p>
                    {t("Supplier TRN", "رقم التسجيل الضريبي للمورد")}:{" "}
                    <bdi>{order.document.trn}</bdi>
                  </p>
                )}
                <p>
                  {t(
                    "Total VAT including service fee",
                    "إجمالي الضريبة شاملاً رسوم الخدمة",
                  )}
                  :{" "}
                  <Money
                    amount={order.document.vat_fils}
                    locale={ar ? "ar" : "en"}
                  />
                </p>
              </>
            )}
            <p>
              {new Intl.DateTimeFormat(ar ? "ar-AE" : "en-AE", {
                dateStyle: "medium",
                timeStyle: "short",
                timeZone: "Asia/Dubai",
              }).format(new Date(order.placed_at || order.paid_at))}
            </p>
            <dl className="ui-breakdown">
              <div>
                <dt>{t("Subtotal before VAT", "المجموع قبل الضريبة")}</dt>
                <dd>
                  <Money
                    amount={order.quote.subtotal_fils}
                    locale={ar ? "ar" : "en"}
                  />
                </dd>
              </div>
              <div>
                <dt>{t("VAT", "ضريبة القيمة المضافة")}</dt>
                <dd>
                  <Money
                    amount={order.quote.vat_fils}
                    locale={ar ? "ar" : "en"}
                  />
                </dd>
              </div>
              <div>
                <dt>{t("Service fee", "رسوم الخدمة")}</dt>
                <dd>
                  <Money
                    amount={order.quote.service_fee_fils}
                    locale={ar ? "ar" : "en"}
                  />
                </dd>
              </div>
              <div className="total">
                <dt>{t("Paid", "المدفوع")}</dt>
                <dd>
                  <Money amount={order.amount_fils} locale={ar ? "ar" : "en"} />
                </dd>
              </div>
              {order.refunded_fils > 0 && (
                <div>
                  <dt>{t("Refunded", "المسترد")}</dt>
                  <dd>
                    <Money
                      amount={order.refunded_fils}
                      locale={ar ? "ar" : "en"}
                    />
                  </dd>
                </div>
              )}
            </dl>
          </Card>
          {order.document?.credits.map((c: any) => (
            <Card key={c.number}>
              <h2>
                {order.document.kind === "tax_invoice"
                  ? t("Tax credit note", "إشعار دائن ضريبي")
                  : t("Refund confirmation", "تأكيد الاسترداد")}
              </h2>
              <p style={{ overflowWrap: "anywhere" }}>{c.number}</p>
              <p>
                {t("Original document", "المستند الأصلي")}:{" "}
                {order.document.number}
              </p>
              <p>
                {order.document.supplier} · {order.document.address}
              </p>
              {order.document.trn && (
                <p>
                  {t("Supplier TRN", "رقم التسجيل الضريبي للمورد")}:{" "}
                  <bdi>{order.document.trn}</bdi>
                </p>
              )}
              <p>
                {new Date(c.issued_at).toLocaleDateString(
                  ar ? "ar-AE" : "en-AE",
                  { timeZone: "Asia/Dubai" },
                )}{" "}
                · {c.reason}
              </p>
              <p>
                {t("Amount credited", "المبلغ الدائن")}:{" "}
                <Money amount={c.amount_fils} locale={ar ? "ar" : "en"} />
              </p>
              <p>
                {t("VAT reversed", "الضريبة المعكوسة")}:{" "}
                <Money amount={c.vat_fils} locale={ar ? "ar" : "en"} />
              </p>
            </Card>
          ))}
          {order.reorder_url && (
            <Button disabled={reordering} onClick={() => void reorderItems()}>
              {t("Order from this table again", "اطلب مجدداً من هذه الطاولة")}
            </Button>
          )}
          <p>
            <a href={ar ? "/policies?lang=ar" : "/policies"}>
              {t("Ordering and refund information", "معلومات الطلب والاسترداد")}
            </a>
          </p>
        </>
      )}
      {reorderRestaurants.length > 0 && (
        <Dialog open title={t("Choose a restaurant to reorder", "اختر مطعماً لإعادة الطلب")}
          closeLabel={t("Close", "إغلاق")} onClose={() => setReorderRestaurants([])}>
          <p>{t("Your previous order included several restaurants. Each new order is paid separately.", "شمل طلبك السابق عدة مطاعم. يُدفع كل طلب جديد بشكل مستقل.")}</p>
          {reorderRestaurants.map(v => <Button key={v.id} disabled={reordering} onClick={() => {
            setReorderRestaurant(v.id);
            void reorderItems(false, v.id);
          }}>{ar ? v.name_ar : v.name}</Button>)}
        </Dialog>
      )}
      {replaceBasket && (
        <Dialog
          open
          title={t("Replace your current basket?", "استبدال سلتك الحالية؟")}
          closeLabel={t("Close", "إغلاق")}
          onClose={() => setReplaceBasket(false)}
        >
          <p>
            {t(
              "Your current basket contains items. Reordering replaces them with the available items from this order, at current prices.",
              "تحتوي سلتك الحالية على أصناف. ستستبدل إعادة الطلب هذه الأصناف بالأصناف المتوفرة من هذا الطلب وبالأسعار الحالية.",
            )}
          </p>
          <Button disabled={reordering} onClick={() => void reorderItems(true)}>
            {t("Replace basket and reorder", "استبدال السلة وإعادة الطلب")}
          </Button>
        </Dialog>
      )}
    </main>
  );
}
