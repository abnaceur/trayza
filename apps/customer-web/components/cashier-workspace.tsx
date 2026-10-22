"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Card, Dialog, Money } from "@hall/ui";
import { operationCall, opMessage, stateLabel } from "../lib/operations-client";
import { useHallLanguage } from "./use-hall-language";
import { Pagination, usePage } from "./pagination";
import { useServiceSession } from "./use-service-session";
export default function CashierWorkspace() {
  const [ar, setAr] = useHallLanguage(),
    [vendors, setVendors] = useState<any[]>([]),
    [vendorId, setVendorId] = useState(""),
    [orders, setOrders] = useState<any[]>([]),
    [error, setError] = useState(0),
    [busy, setBusy] = useState(false),
    [search, setSearch] = useState(""),
    [tab, setTab] = useState("unpaid"),
    [confirm, setConfirm] = useState<any>(null),
    [method, setMethod] = useState("cash");
  const paging = usePage(vendorId + ":" + tab + ":" + search);
  const [total, setTotal] = useState(0), [totals, setTotals] = useState<Record<string, number>>({});
  const queryKey = `${vendorId}:${tab}:${search}:${paging.page}`;
  const currentQuery = useRef(queryKey);
  currentQuery.current = queryKey;
  const currentVendor = useRef(vendorId),
    vendor = vendors.find((v) => v.id === vendorId),
    t = (en: string, arabic: string) => (ar ? arabic : en);
  currentVendor.current = vendorId;
  useServiceSession(!!vendor);
  useEffect(() => {
    void operationCall("access")
      .then((a) => {
        const rows = a.vendors.filter(
          (v: any) =>
            a.platform_verified ||
            a.assignments.some(
              (s: any) =>
                (s.role === "venue_admin" && s.venueId === v.venue_id) ||
                (s.role === "vendor_admin" && s.vendorId === v.id),
            ),
        );
        setVendors(rows);
        setVendorId(rows[0]?.id || "");
        if (!rows.length) setError(403);
      })
      .catch((e) => setError(e.status || 503));
  }, []);
  const refresh = useCallback(async () => {
    if (!vendor) return;
    try {
      const result = await operationCall("cashier", { venue_id: vendor.venue_id, vendor_id: vendor.id, status: tab, q: search, limit: paging.size, offset: paging.offset });
      if (currentQuery.current === queryKey) {
        setTotal(result.pagination.total);
        setTotals(result.totals);
        if (paging.page > 1 && paging.offset >= result.pagination.total) { paging.setPage(Math.max(1, Math.ceil(result.pagination.total / paging.size))); return; }
        setOrders(result.orders);
        setError(0);
      }
    } catch (e: any) {
      if (currentQuery.current !== queryKey) return;
      setError(e.status || 503);
    }
  }, [vendor, tab, search, paging.page]);
  useEffect(() => {
    setOrders([]);
    void refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 5000);
    return () => clearInterval(timer);
  }, [refresh]);
  const collect = async () => {
    if (!confirm || busy) return;
    setBusy(true);
    try {
      await operationCall("cashier-save", {
        action: "collect",
        id: confirm.id,
        key: confirm.key,
        version: confirm.version,
        amount_fils: confirm.amount_fils,
        method,
      });
      setConfirm(null);
      await refresh();
    } catch (e: any) {
      setError(e.status || 503);
      if (e.status === 409) {
        setConfirm(null);
        await refresh();
      }
    } finally {
      setBusy(false);
    }
  };
  const visible = orders;
  return (
    <main
      id="main"
      className="ops-workspace cashier-workspace"
      dir={ar ? "rtl" : "ltr"}
    >
      <header className="ops-header">
        <a className="wordmark" href="/staff">
          Trayza
        </a>
        <div className="ops-actions">
          <a href="/kitchen">{t("Kitchen", "المطبخ")}</a>
          <Button variant="ghost" onClick={() => setAr(!ar)}>
            {ar ? "English" : "العربية"}
          </Button>
        </div>
      </header>
      <p className="eyebrow">{vendor?.name}</p>
      <h1>{t("Cashier", "الكاشير")}</h1>
      <p>
        {t(
          "Orders go straight to the kitchen. Confirm payment only after receiving the full amount.",
          "تُرسل الطلبات مباشرةً إلى المطبخ. أكّد الدفع بعد استلام المبلغ كاملاً فقط.",
        )}
      </p>
      {vendors.length > 1 && (
        <label>
          {t("Restaurant", "المطعم")}
          <select
            value={vendorId}
            onChange={(e) => setVendorId(e.target.value)}
          >
            {vendors.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {error > 0 && (
        <p className="ui-banner" role="alert">
          {opMessage(error, ar)}{" "}
          <a href="/staff">{t("Sign in", "تسجيل الدخول")}</a>
        </p>
      )}
      <div className="cashier-toolbar">
        <div className="ops-actions">
          {["unpaid", "paid"].map((s) => (
            <Button
              key={s}
              variant={tab === s ? "primary" : "secondary"}
              onClick={() => setTab(s)}
            >
              {s === "unpaid"
                ? t("Payment due", "بانتظار الدفع")
                : t("Paid today", "مدفوع اليوم")}{" "}
              · {totals[s] || 0}
            </Button>
          ))}
        </div>
        <label>
          <span className="sr-only">
            {t("Search order or table", "بحث برقم الطلب أو الطاولة")}
          </span>
          <input
            type="search"
            placeholder={t(
              "Search order or table",
              "بحث برقم الطلب أو الطاولة",
            )}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <Button variant="ghost" onClick={() => void refresh()}>
          {t("Refresh", "تحديث")}
        </Button>
      </div>
      <Pagination page={paging.page} total={total} onChange={paging.setPage} ar={ar} disabled={busy} />
      <div className="cashier-grid">
        {visible.map((o) => (
          <Card key={o.id}>
            <div className="cashier-order-heading">
              <h2>#{o.number}</h2>
              <Money amount={o.amount_fils} locale={ar ? "ar" : "en"} />
            </div>
            <p>
              {o.fulfillment === "pickup"
                ? t("Counter pickup", "استلام من المطعم")
                : o.table_label}{" "}
              · {stateLabel(o.status, ar)}
            </p>
            <ul>
              {o.lines.map((l: any) => (
                <li key={l.line_id}>
                  {l.quantity} × {ar ? l.name_ar : l.name}
                  {l.modifiers?.length > 0 && (
                    <small>
                      {" "}
                      ·{" "}
                      {l.modifiers
                        .map((m: any) => (ar ? m.name_ar : m.name))
                        .join(", ")}
                    </small>
                  )}
                </li>
              ))}
            </ul>
            {o.payment_status === "unpaid" ? (
              <Button
                onClick={() => {
                  setMethod("cash");
                  setConfirm({ ...o, key: crypto.randomUUID() });
                }}
              >
                {t("Collect payment", "تحصيل الدفع")}
              </Button>
            ) : (
              <p className="cashier-paid">
                {t("Payment received", "تم استلام الدفع")}
              </p>
            )}
          </Card>
        ))}
      </div>
      {!visible.length && !error && (
        <p className="cashier-empty">
          {t(
            "No orders to show. New orders appear automatically.",
            "لا توجد طلبات للعرض. تظهر الطلبات الجديدة تلقائياً.",
          )}
        </p>
      )}
      {confirm && (
        <Dialog
          open
          closeLabel={t("Close", "إغلاق")}
          onClose={() => {
            if (!busy) setConfirm(null);
          }}
          title={t(
            `Confirm payment · #${confirm.number}`,
            `تأكيد الدفع · #${confirm.number}`,
          )}
        >
          <p>
            {t("Confirm only after you have received:", "أكّد فقط بعد استلام:")}
          </p>
          <p className="cashier-amount">
            <Money amount={confirm.amount_fils} locale={ar ? "ar" : "en"} />
          </p>
          <label>
            {t("Payment received by", "طريقة استلام الدفع")}
            <select
              value={method}
              disabled={busy}
              onChange={(e) => setMethod(e.target.value)}
            >
              <option value="cash">{t("Cash", "نقداً")}</option>
              <option value="card_terminal">
                {t("Card at cashier terminal", "بطاقة عبر جهاز الكاشير")}
              </option>
            </select>
          </label>
          <div className="ops-actions">
            <Button disabled={busy} onClick={() => void collect()}>
              {t("Confirm payment received", "تأكيد استلام الدفع")}
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => setConfirm(null)}
            >
              {t("Cancel", "إلغاء")}
            </Button>
          </div>
        </Dialog>
      )}
    </main>
  );
}
