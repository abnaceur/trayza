"use client";
import { PaginatedList } from "./pagination";
import { useEffect, useState } from "react";
import { Card, Money } from "@hall/ui";
import { staffCall } from "../lib/menu-types";
export default function AnalyticsPanel({
  venue,
  vendor,
  date,
  ar,
}: {
  venue: string;
  vendor?: string;
  date: string;
  ar: boolean;
}) {
  const [data, setData] = useState<any>(null),
    [error, setError] = useState(""),
    t = (en: string, a: string) => (ar ? a : en);
  useEffect(() => {
    let active = true;
    setData(null);
    setError("");
    void staffCall("analytics", {
      venue_id: venue,
      date,
      ...(vendor ? { vendor_id: vendor } : {}),
    })
      .then((r) => {
        if (active) setData(r);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [venue, vendor, date]);
  if (error === "SUBSCRIPTION_FEATURE_REQUIRED")
    return (
      <p role="status">
        {t(
          "Operational reporting requires the Service plan.",
          "تقارير التشغيل تتطلب باقة الخدمة.",
        )}{" "}
        <a href="/subscriptions">
          {t("Upgrade subscription", "ترقية الاشتراك")}
        </a>
      </p>
    );
  if (error)
    return (
      <p role="alert">
        {t(
          "Operational analytics could not be loaded. Refresh to retry.",
          "تعذر تحميل المؤشرات التشغيلية. حدّث الصفحة للمحاولة.",
        )}
      </p>
    );
  if (!data)
    return (
      <p role="status">
        {t("Loading operational analytics…", "جارٍ تحميل المؤشرات التشغيلية…")}
      </p>
    );
  const percentage = (n: number, d: number) =>
    d
      ? `${Math.round((n / d) * 100)}%`
      : t("No observations", "لا توجد قياسات");
  return (
    <section>
      <h2>{t("Service performance", "أداء الخدمة")}</h2>
      <div className="operations-grid">
        <Card>
          <h3>{t("Gross item sales", "إجمالي مبيعات الأصناف")}</h3>
          <Money amount={data.gross_fils} locale={ar ? "ar" : "en"} />
          <p>
            {t(
              "Before refunds and venue fees; use the statement for net settlement.",
              "قبل الاستردادات ورسوم القاعة؛ استخدم الكشف لصافي التسوية.",
            )}
          </p>
        </Card>
        <Card>
          <h3>{t("Orders and average value", "الطلبات ومتوسط القيمة")}</h3>
          <p>
            {data.master_orders} ·{" "}
            <Money
              amount={
                data.master_orders
                  ? Math.round(data.gross_fils / data.master_orders)
                  : 0
              }
              locale={ar ? "ar" : "en"}
            />
          </p>
          <p>
            {t("Kitchens per order", "المطابخ لكل طلب")}:{" "}
            {data.master_orders
              ? (data.vendor_orders / data.master_orders).toFixed(2)
              : "—"}
          </p>
        </Card>
        <Card>
          <h3>{t("Kitchen acceptance", "قبول المطبخ")}</h3>
          <p>
            {t("Accepted", "مقبول")}:{" "}
            {percentage(data.accepted, data.vendor_orders)}
          </p>
          <p>
            {t("Rejected / cancelled", "مرفوض / ملغي")}: {data.rejected} /{" "}
            {data.cancelled}
          </p>
          <p>
            {t("Late among prepared orders", "التأخر بين الطلبات المحضرة")}:{" "}
            {percentage(data.late_orders, data.prepared_orders)}
          </p>
        </Card>
        <Card>
          <h3>{t("Preparation and availability", "التحضير والتوافر")}</h3>
          <p>
            {t("Average preparation · seconds", "متوسط التحضير · ثانية")}:{" "}
            {data.average_preparation_seconds === null
              ? "—"
              : Math.round(data.average_preparation_seconds)}
          </p>
          <p>
            {t("Sold-out events", "مرات نفاد الأصناف")}: {data.sold_out_events}
          </p>
        </Card>
      </div>
      <Card>
        <h3>
          {t("Hourly orders · Dubai time", "الطلبات بالساعة · توقيت دبي")}
        </h3>
        <div className="hourly-bars" role="list">
          {Array.from({ length: 24 }, (_, hour) => {
            const count = Number(
                data.hourly.find((h: any) => h.hour === hour)?.orders || 0,
              ),
              max = Math.max(
                1,
                ...data.hourly.map((h: any) => Number(h.orders)),
              );
            return (
              <div
                key={hour}
                role="listitem"
                aria-label={`${hour}:00 · ${count}`}
              >
                <span>{String(hour).padStart(2, "0")}:00</span>
                <meter
                  aria-label={`${hour}:00`}
                  min={0}
                  max={max}
                  value={count}
                />
                <strong>{count}</strong>
              </div>
            );
          })}
        </div>
      </Card>
      <Card>
        <h3>{t("Top 20 products", "أفضل ٢٠ صنفاً")}</h3>
        {!data.products.length ? (
          <p>{t("No sales in this period", "لا توجد مبيعات في هذه الفترة")}</p>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>{t("Product", "الصنف")}</th>
                  <th>{t("Quantity", "الكمية")}</th>
                  <th>{t("Gross sales", "إجمالي المبيعات")}</th>
                </tr>
              </thead>
              <tbody>
                <PaginatedList
                  items={data.products}
                  ar={ar}
                  resetKey={date + venue}
                  tableColumns={3}
                  render={(p: any) => (
                    <tr key={`${p.id}:${p.name}`}>
                      <td>{ar ? p.name_ar : p.name}</td>
                      <td>{p.quantity}</td>
                      <td>
                        <Money
                          amount={Number(p.gross_fils)}
                          locale={ar ? "ar" : "en"}
                        />
                      </td>
                    </tr>
                  )}
                />
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </section>
  );
}
