"use client";
import { Pagination, useCursorPages, PaginatedList } from "./pagination";
import { nameFor } from "../lib/menu-types";
import { useHallLanguage } from "./use-hall-language";
import AnalyticsPanel from "./analytics-panel";
import { useEffect, useRef, useState } from "react";
import { Button, Card, Field, Money, Badge, Dialog } from "@hall/ui";
import { staffCall } from "../lib/menu-types";
const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dubai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
const decimal = (v: number) => (v / 100).toFixed(2);
function download(name: string, rows: unknown[][]) {
  const cell = (v: unknown) => {
      const s = String(v ?? "");
      return `"${(/^[=+@\-\t\r]/.test(s) ? "'" + s : s).replaceAll('"', '""')}"`;
    },
    blob = new Blob(
      ["\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n")],
      { type: "text/csv;charset=utf-8" },
    ),
    url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
export default function SettlementWorkspace() {
  const [ar, setAr] = useHallLanguage(),
    [access, setAccess] = useState<any>(null),
    [venue, setVenue] = useState(""),
    [vendor, setVendor] = useState(""),
    [date, setDate] = useState(today),
    [report, setReport] = useState<any>(null),
    [closed, setClosed] = useState<any>(null),
    [orders, setOrders] = useState<any[]>([]),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [dialog, setDialog] = useState<any>(null),
    [reason, setReason] = useState(""),
    [values, setValues] = useState<Record<string, string>>({});
  const refreshVersion = useRef(0);
  const request = useRef<{ hash: string; key: string } | null>(null),
    t = (en: string, arabic: string) => (ar ? arabic : en);
  const admin =
    access &&
    (access.platform_verified ||
      access.assignments.some(
        (a: any) => a.role === "venue_admin" && a.venueId === venue,
      ));
  useEffect(() => {
    document.documentElement.lang = ar ? "ar" : "en";
    document.documentElement.dir = ar ? "rtl" : "ltr";
  }, [ar]);
  useEffect(() => {
    void staffCall("access")
      .then((a) => {
        setAccess(a);
        const requested = new URLSearchParams(window.location.search).get("venue_id");
        const v = a.venues.find((row: { id: string }) => row.id === requested)?.id || a.venues[0]?.id || "";
        setVenue(v);
        if (
          !a.platform_verified &&
          !a.assignments.some(
            (s: any) => s.role === "venue_admin" && s.venueId === v,
          )
        )
          setVendor(
            a.assignments.find((s: any) => s.role === "vendor_admin" && s.venueId === v && s.vendorId === new URLSearchParams(window.location.search).get("vendor_id"))?.vendorId || a.assignments.find(
              (s: any) => s.role === "vendor_admin" && s.venueId === v,
            )?.vendorId || "",
          );
      })
      .catch(() => setError("access"));
  }, []);
  const paging = useCursorPages(venue + vendor + date);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const refresh = async () => {
    if (!venue) return;
    const version = ++refreshVersion.current;
    setBusy(true);
    try {
      const scope = {
          venue_id: venue,
          date,
          ...(vendor ? { vendor_id: vendor } : {}),
        },
        r = await staffCall("settlements", scope);
      const orderPage = await staffCall("finance", { ...scope, limit: 24, ...(paging.cursor ? { cursor: paging.cursor } : {}) });
      if (version !== refreshVersion.current) return;
      setReport(r.report);
      setClosed(r.closed);
      setOrders(orderPage.orders);
      setNextCursor(orderPage.next_cursor);
      setError("");
    } catch {
      if (version === refreshVersion.current) setError("read");
    } finally {
      if (version === refreshVersion.current) setBusy(false);
    }
  };
  useEffect(() => {
    setReport(null);
    setOrders([]);
    void refresh();
  }, [venue, vendor, date, paging.cursor]);
  const open = (d: any) => {
    setDialog(d);
    setReason("");
    setValues(
      d.kind === "statement"
        ? {
            captured: decimal(d.order.amount_fils),
            refunded: decimal(d.order.refunded_fils),
            fee: "0.00",
            reference: "",
          }
        : {},
    );
    setError("");
    request.current = null;
  };
  const submit = async () => {
    if (!dialog) return;
    setBusy(true);
    try {
      let operation = "",
        body: any;
      if (dialog.kind === "close") {
        operation = "settlement-close";
        body = { venue_id: venue, date, reason };
      } else if (dialog.kind === "statement") {
        operation = "provider-statement";
        const captured = Math.round(Number(values.captured) * 100),
          refunded = Math.round(Number(values.refunded) * 100),
          fee = Math.round(Number(values.fee) * 100);
        body = {
          master_id: dialog.order.id,
          captured_fils: captured,
          refunded_fils: refunded,
          provider_fee_fils: fee,
          net_fils: captured - refunded - fee,
          reference: values.reference,
          reason,
        };
      } else {
        operation = "refund-save";
        const selected = dialog.order.vendors
          .flatMap((v: any) =>
            v.lines.map((l: any) => ({
              vendor_order_id: v.id,
              line_id: l.line_id,
              amount_fils: Math.round(Number(values[l.line_id] || 0) * 100),
            })),
          )
          .filter((l: any) => l.amount_fils > 0);
        body = {
          master_id: dialog.order.id,
          allocations: selected,
          service_fee_fils: Math.round(Number(values.service_fee || 0) * 100),
          reason,
        };
      }
      const hash = JSON.stringify({ operation, body });
      if (request.current?.hash !== hash)
        request.current = { hash, key: crypto.randomUUID() };
      const r = await staffCall(operation, {
        ...body,
        key: request.current.key,
      });
      request.current = null;
      setDialog(null);
      setNotice(
        r.status === "succeeded" ? "refunded" : r.status ? "pending" : "saved",
      );
      await refresh();
    } catch (e) {
      setError((e as Error).message === "409" ? "conflict" : "save");
    } finally {
      setBusy(false);
    }
  };
  const errorText =
    error === "conflict"
      ? t(
          "The balance changed, the service day is still open, or reconciliation is incomplete. Refresh and review before retrying.",
          "تغير الرصيد أو لم ينته يوم الخدمة أو لم تكتمل المطابقة. حدّث وراجع قبل المحاولة.",
        )
      : t(
          "This action could not be confirmed. Review your access and values, then retry.",
          "تعذر تأكيد الإجراء. راجع الصلاحيات والقيم ثم أعد المحاولة.",
        );
  return (
    <main
      id="main"
      tabIndex={-1}
      className="ops-workspace"
      dir={ar ? "rtl" : "ltr"}
    >
      <header className="ops-header">
        <a href="/staff" className="wordmark">
          Trayza<span>{t("Daily settlement", "التسوية اليومية")}</span>
        </a>
        <Button variant="ghost" onClick={() => setAr(!ar)}>
          {ar ? "English" : "العربية"}
        </Button>
      </header>
      <div className="ops-content">
        <h1>{t("Every dirham, explained.", "كل درهم واضح.")}</h1>
        <p>
          {t(
            "AED · Dubai service days. Refunds and fee adjustments appear on the day they are posted.",
            "درهم إماراتي · أيام الخدمة بتوقيت دبي. تظهر الاستردادات وتعديلات الرسوم في يوم تسجيلها.",
          )}
        </p>
        <div className="ops-actions">
          <Field label={t("Venue", "القاعة")}>
            <select
              value={venue}
              onChange={(e) => {
                setVenue(e.target.value);
                setVendor("");
              }}
            >
              {access?.venues.map((v: any) => (
                <option key={v.id} value={v.id}>
                  {nameFor(v, ar)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("Service date", "تاريخ الخدمة")}>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </Field>
          {admin && (
            <Field label={t("Vendor", "المطعم")}>
              <select
                value={vendor}
                onChange={(e) => setVendor(e.target.value)}
              >
                <option value="">{t("All vendors", "كل المطاعم")}</option>
                {access?.vendors.map((v: any) => (
                  <option key={v.id} value={v.id}>
                    {nameFor(v, ar)}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => void refresh()}
          >
            {t("Refresh", "تحديث")}
          </Button>
        </div>
        {error && !dialog && (
          <p role="alert" className="ui-banner">
            {errorText}
          </p>
        )}
        {notice && (
          <p role="status" className="ui-banner">
            {notice === "refunded"
              ? t(
                  "The provider confirmed the refund.",
                  "أكد مزود الدفع الاسترداد.",
                )
              : notice === "pending"
                ? t(
                    "Refund requested. It remains reserved until provider confirmation.",
                    "تم طلب الاسترداد. يبقى المبلغ محجوزاً حتى تأكيد المزود.",
                  )
                : t("Financial record saved.", "تم حفظ السجل المالي.")}
          </p>
        )}
        {report && (
          <AnalyticsPanel venue={venue} vendor={vendor} date={date} ar={ar} />
        )}
        {report && (
          <>
            <div className="ops-actions">
              <Badge tone={closed ? "success" : "neutral"}>
                {closed
                  ? t("Locked statement", "كشف مقفل")
                  : t("Open statement", "كشف مفتوح")}
              </Badge>
              <Button
                variant="secondary"
                onClick={() =>
                  download(`settlement-${date}.csv`, [
                    [
                      "Vendor",
                      "Orders",
                      "Gross AED",
                      "Refunds AED",
                      "Commission AED",
                      "Provider fees AED",
                      "Net AED",
                      "Net VAT AED",
                    ],
                    ...report.vendors.map((v: any) => [
                      v.name,
                      v.orders,
                      decimal(v.gross_fils),
                      decimal(v.refunded_fils),
                      decimal(v.commission_fils),
                      decimal(v.provider_fee_fils),
                      decimal(v.net_fils),
                      decimal(v.vat_fils),
                    ]),
                  ])
                }
              >
                {t("Download vendor CSV", "تنزيل كشف المطاعم CSV")}
              </Button>
              <Button
                variant="secondary"
                onClick={() =>
                  download(`transactions-${date}.csv`, [
                    [
                      "Journal",
                      "Order",
                      "Kind",
                      "AED",
                      "Occurred UTC",
                      "Posted UTC",
                    ],
                    ...report.transactions.map((j: any) => [
                      j.id,
                      j.master_id,
                      j.kind,
                      decimal(j.amount_fils),
                      j.occurred_at,
                      j.posted_at,
                    ]),
                  ])
                }
              >
                {t("Download transactions", "تنزيل المعاملات")}
              </Button>
              {admin && !vendor && !closed && (
                <Button disabled={busy} onClick={() => open({ kind: "close" })}>
                  {t("Close service day", "إقفال يوم الخدمة")}
                </Button>
              )}
            </div>
            {!vendor && (
              <Card>
                <h2>{t("Venue reconciliation", "مطابقة القاعة")}</h2>
                <a href="/bank-settlements">{t("Bank payout evidence and independent review", "أدلة التحويلات البنكية والمراجعة المستقلة")}</a>
                <p>{t("Restaurant-direct balances are reporting only, not amounts owed by the mall. Reconciliation does not confirm a bank payout.", "أرصدة الدفع المباشر للمطاعم لأغراض التقارير فقط وليست مبالغ مستحقة على القاعة. المطابقة لا تؤكد وصول تحويل بنكي.")}</p>
                <dl className="ui-breakdown">
                  {[
                    ["captured_fils", "Captured payments", "المدفوعات المحصلة"],
                    [
                      "refunded_fils",
                      "Confirmed refunds",
                      "الاستردادات المؤكدة",
                    ],
                    ["vendor_net_fils", "Mall payable to restaurants", "مستحقات المطاعم على القاعة"],
                    ["restaurant_direct_net_fils", "Restaurant-direct net (reporting)", "صافي الدفع المباشر للمطاعم (تقارير)"],
                    [
                      "venue_commission_fils",
                      "Venue commission",
                      "عمولة القاعة",
                    ],
                    [
                      "venue_service_fee_fils",
                      "Venue service fees",
                      "رسوم خدمة القاعة",
                    ],
                    [
                      "venue_provider_fee_fils",
                      "Provider fees borne by venue",
                      "رسوم الدفع التي تتحملها القاعة",
                    ],
                    [
                      "provider_net_fils",
                      "Expected provider balance",
                      "رصيد مزود الدفع المتوقع",
                    ],
                    ["difference_fils", "Ledger difference", "فرق الدفتر"],
                  ].map(([key, en, arabic]) => (
                    <div key={key}>
                      <dt>{t(en, arabic)}</dt>
                      <dd>
                        <Money amount={report[key] ?? 0} locale={ar ? "ar" : "en"} />
                      </dd>
                    </div>
                  ))}
                </dl>
                {report.unposted_orders > 0 && (
                  <p role="alert" className="ui-banner">
                    {t(
                      `${report.unposted_orders} paid orders await ledger recovery. This statement is incomplete.`,
                      `${report.unposted_orders} طلبات مدفوعة تنتظر استعادة القيود. هذا الكشف غير مكتمل.`,
                    )}
                  </p>
                )}
                <p>
                  {report.provider_exceptions.length
                    ? t(
                        `${report.provider_exceptions.length} order(s) require a provider statement or difference review.`,
                        `${report.provider_exceptions.length} طلبات تتطلب كشف المزود أو مراجعة الفروقات.`,
                      )
                    : t(
                        "No unresolved provider statement differences for these entries.",
                        "لا توجد فروقات معلقة في كشف المزود لهذه القيود.",
                      )}
                </p>
                <PaginatedList items={report.provider_exceptions} ar={ar} resetKey={date + venue + vendor} render={(e: any) => (
                  <p key={e.master_id}>
                    #{e.number} ·{" "}
                    {e.reason === "STATEMENT_REQUIRED"
                      ? t("Statement required", "الكشف مطلوب")
                      : t("Amount differs", "المبلغ مختلف")}
                  </p>
                )} />
              </Card>
            )}
            <div
              className="table-scroll"
              tabIndex={0}
              role="region"
              aria-label={t("Vendor balances", "أرصدة المطاعم")}
            >
              <table>
                <caption>
                  {t(
                    "Vendor balances for this service day",
                    "أرصدة المطاعم ليوم الخدمة",
                  )}
                </caption>
                <thead>
                  <tr>
                    {[
                      t("Vendor", "المطعم"),
                      t("Orders", "الطلبات"),
                      t("Sales", "المبيعات"),
                      t("Refunds", "الاستردادات"),
                      t("Commission", "العمولة"),
                      t("Provider fees", "رسوم الدفع"),
                      t("Net balance", "صافي الرصيد"),
                    ].map((h) => (
                      <th key={h} scope="col">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <PaginatedList items={report.vendors} ar={ar} resetKey={date + venue + vendor} tableColumns={7} render={(v: any) => (
                    <tr key={v.id}>
                      <th scope="row">{ar ? v.name_ar : v.name}</th>
                      <td>{v.orders}</td>
                      {[
                        "gross_fils",
                        "refunded_fils",
                        "commission_fils",
                        "provider_fee_fils",
                        "net_fils",
                      ].map((k) => (
                        <td key={k}>
                          <Money amount={v[k]} locale={ar ? "ar" : "en"} />
                        </td>
                      ))}
                    </tr>
                  )} />
                </tbody>
              </table>
            </div>
          </>
        )}
        <h2>{t("Orders and refunds", "الطلبات والاستردادات")}</h2>
        {!busy && !orders.length && (
          <p>
            {t(
              "No financial activity for this date.",
              "لا يوجد نشاط مالي لهذا التاريخ.",
            )}
          </p>
        )}
        <Pagination page={paging.page} hasNext={!!nextCursor} onChange={page => paging.change(page, nextCursor)} ar={ar} disabled={busy} />
        {orders.map((o) => (
          <Card key={o.id}>
            <h3>
              #{o.number} · {o.table}
            </h3>
            {!vendor && (
              <p>
                {t("Paid", "مدفوع")}{" "}
                <Money amount={o.amount_fils} locale={ar ? "ar" : "en"} /> ·{" "}
                {o.provider}
              </p>
            )}
            {o.vendors.map((v: any) => (
              <div key={v.id}>
                <h4>{ar ? v.name_ar : v.name}</h4>
                <p>
                  <Money
                    amount={v.total_fils - v.refunded_fils}
                    locale={ar ? "ar" : "en"}
                  />
                </p>
                {v.lines.map((l: any) => (
                  <p key={l.line_id}>
                    {l.quantity} × {ar ? l.name_ar : l.name} ·{" "}
                    <Money amount={l.total_fils} locale={ar ? "ar" : "en"} />
                  </p>
                ))}
              </div>
            ))}
            {o.refunds?.map((r: any) => (
              <p key={r.id}>
                {t("Refund", "استرداد")}{" "}
                <Money amount={r.amount_fils} locale={ar ? "ar" : "en"} /> ·{" "}
                {r.status === "succeeded"
                  ? t("Confirmed", "مؤكد")
                  : r.status === "failed"
                    ? t("Failed", "فشل")
                    : t("Pending review", "بانتظار المراجعة")}
              </p>
            ))}
            {admin && !vendor && (
              <div className="ops-actions">
                <Button
                  variant="secondary"
                  onClick={() => open({ kind: "refund", order: o })}
                >
                  {t("Refund items", "استرداد منتجات")}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => open({ kind: "statement", order: o })}
                >
                  {t("Record provider statement", "تسجيل كشف المزود")}
                </Button>
              </div>
            )}
          </Card>
        ))}
        <Dialog
          open={!!dialog}
          title={
            dialog?.kind === "close"
              ? t("Close service day", "إقفال يوم الخدمة")
              : dialog?.kind === "statement"
                ? t("Record provider statement", "تسجيل كشف المزود")
                : t("Refund selected items", "استرداد المنتجات المحددة")
          }
          closeLabel={t("Close", "إغلاق")}
          onClose={() => {
            if (!busy) setDialog(null);
          }}
        >
          {dialog && (
            <form
              className="ops-form"
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
            >
              {error && (
                <p role="alert" className="ui-banner">
                  {errorText}
                </p>
              )}
              {dialog.kind === "close" ? (
                <p>
                  {t(
                    "This locks the daily statement. Later refunds are posted to their own service day.",
                    "يُقفل هذا الإجراء الكشف اليومي. تُسجل الاستردادات اللاحقة في يومها.",
                  )}
                </p>
              ) : dialog.kind === "statement" ? (
                <>
                  <p>
                    {t(
                      "Enter cumulative figures from the provider report for this charge. This records evidence; it does not move funds.",
                      "أدخل الأرقام التراكمية من تقرير المزود لهذه العملية. يسجل ذلك مستند المطابقة ولا ينقل أموالاً.",
                    )}
                  </p>
                  {[
                    ["captured", "Captured (AED)", "المحصّل (درهم)"],
                    ["refunded", "Refunded (AED)", "المسترد (درهم)"],
                    ["fee", "Provider fees (AED)", "رسوم المزود (درهم)"],
                    ["reference", "Statement reference", "مرجع الكشف"],
                  ].map(([k, en, arabic]) => (
                    <Field key={k} label={t(en, arabic)}>
                      <input
                        required
                        type={k === "reference" ? "text" : "number"}
                        min="0"
                        step="0.01"
                        value={values[k] || ""}
                        onChange={(e) =>
                          setValues({ ...values, [k]: e.target.value })
                        }
                      />
                    </Field>
                  ))}
                </>
              ) : (
                <>
                  <p>
                    {t(
                      "Enter the amount to refund for each affected item. Pending refunds already reserve their amounts.",
                      "أدخل المبلغ المسترد لكل منتج متأثر. مبالغ الاستردادات المعلقة محجوزة مسبقاً.",
                    )}
                  </p>
                  <Button
                    variant="secondary"
                    onClick={() =>
                      setValues(
                        Object.fromEntries([
                          ...dialog.order.vendors.flatMap((v: any) =>
                            v.lines.map((l: any) => [
                              l.line_id,
                              decimal(l.remaining_fils),
                            ]),
                          ),
                          [
                            "service_fee",
                            decimal(dialog.order.service_fee_remaining_fils),
                          ],
                        ]),
                      )
                    }
                  >
                    {t(
                      "Select all remaining amounts",
                      "تحديد جميع المبالغ المتبقية",
                    )}
                  </Button>
                  {dialog.order.vendors.map((v: any) => (
                    <fieldset key={v.id}>
                      <legend>{ar ? v.name_ar : v.name}</legend>
                      {v.lines.map((l: any) => (
                        <Field
                          key={l.line_id}
                          label={`${ar ? l.name_ar : l.name} (AED)`}
                          hint={t(
                            `Available: ${decimal(l.remaining_fils)} AED`,
                            `متاح: ${decimal(l.remaining_fils)} درهم`,
                          )}
                        >
                          <input
                            type="number"
                            min="0"
                            max={decimal(l.remaining_fils)}
                            step="0.01"
                            value={values[l.line_id] || ""}
                            disabled={!l.remaining_fils}
                            onChange={(e) =>
                              setValues({
                                ...values,
                                [l.line_id]: e.target.value,
                              })
                            }
                          />
                        </Field>
                      ))}
                    </fieldset>
                  ))}
                  {dialog.order.service_fee_remaining_fils > 0 && (
                    <Field
                      label={t(
                        "Service fee refund (AED)",
                        "استرداد رسوم الخدمة (درهم)",
                      )}
                    >
                      <input
                        type="number"
                        min="0"
                        max={decimal(dialog.order.service_fee_remaining_fils)}
                        step="0.01"
                        value={values.service_fee || ""}
                        onChange={(e) =>
                          setValues({ ...values, service_fee: e.target.value })
                        }
                      />
                    </Field>
                  )}
                </>
              )}
              <Field label={t("Reason", "السبب")}>
                <textarea
                  required
                  minLength={3}
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </Field>
              <Button type="submit" disabled={busy}>
                {dialog.kind === "refund"
                  ? t("Confirm refund request", "تأكيد طلب الاسترداد")
                  : t("Confirm and save", "تأكيد وحفظ")}
              </Button>
            </form>
          )}
        </Dialog>
      </div>
    </main>
  );
}
