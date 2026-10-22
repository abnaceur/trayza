"use client";
import { Pagination, usePage, PaginatedList } from "./pagination";
import { nameFor } from "../lib/menu-types";
import { useHallLanguage } from "./use-hall-language";
import AnalyticsPanel from "./analytics-panel";
import { useEffect, useRef, useState } from "react";
import { Button, Card, Field, Dialog, Badge } from "@hall/ui";
import { staffCall } from "../lib/menu-types";
import { stateLabel } from "../lib/operations-client";
const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dubai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export default function OperationsWorkspace() {
  const [ar, setAr] = useHallLanguage(),
    [access, setAccess] = useState<any>(null),
    [venue, setVenue] = useState(""),
    [date, setDate] = useState(today),
    [data, setData] = useState<any>(null),
    [tab, setTab] = useState("orders"),
    [search, setSearch] = useState(""),
    [vendor, setVendor] = useState(""),
    [status, setStatus] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [dialog, setDialog] = useState<any>(null),
    [values, setValues] = useState<any>({}),
    [reason, setReason] = useState(""),
    [notice, setNotice] = useState("");
  const paging = usePage(venue + date + vendor + status + search);
  const t = (en: string, a: string) => (ar ? a : en),
    request = useRef<{ hash: string; key: string } | null>(null),
    generation = useRef(0);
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
        setVenue(a.venues.find((v: { id: string }) => v.id === requested)?.id || a.venues[0]?.id || "");
      })
      .catch(() => setError("access"));
  }, []);
  const refresh = async () => {
    if (!venue) return;
    const gen = ++generation.current;
    try {
      const r = await staffCall("overview", { venue_id: venue, date, vendor_id: vendor, status, q: search, limit: paging.size, offset: paging.offset });
      if (gen === generation.current && paging.page > 1 && paging.offset >= r.pagination.total) { paging.setPage(Math.max(1, Math.ceil(r.pagination.total / paging.size))); return; }
      if (gen === generation.current) {
        setData(r);
        setError("");
      }
    } catch {
      if (gen === generation.current) setError("load");
    }
  };
  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 15000);
    return () => {
      generation.current++;
      clearInterval(timer);
    };
  }, [venue, date, vendor, status, search, paging.page]);
  useEffect(() => { setData(null); setVendor(""); }, [venue]);
  const open = (d: any, v: any = {}) => {
    setDialog(d);
    setValues(v);
    setReason("");
    setNotice("");
    request.current = null;
  };
  const save = async () => {
    setBusy(true);
    try {
      const command = { ...dialog.command, ...values };
      const payload = dialog.kind === "create" ? { ...values } : { command };
      const body =
        dialog.kind === "transition"
          ? {
              id: dialog.order.id,
              version: dialog.order.version,
              command: { action: "transition", status: values.status },
            }
          : { venue_id: venue, ...payload };
      const hash = JSON.stringify({ body, reason });
      if (request.current?.hash !== hash)
        request.current = { hash, key: crypto.randomUUID() };
      await staffCall(
        dialog.kind === "create"
          ? "vendor-create"
          : dialog.kind === "transition"
            ? "order-save"
            : "operation-save",
        { ...body, key: request.current.key, reason },
      );
      setDialog(null);
      setNotice("saved");
      await refresh();
    } catch {
      setError("save");
    } finally {
      setBusy(false);
    }
  };
  const orders = data?.orders || [];
  const input = (
    key: string,
    label: string,
    type = "text",
    extra: any = {},
  ) => (
    <Field label={label}>
      <input
        type={type}
        value={values[key] ?? ""}
        onChange={(e) =>
          setValues({
            ...values,
            [key]: type === "number" ? Number(e.target.value) : e.target.value,
          })
        }
        required
        {...extra}
      />
    </Field>
  );
  return (
    <main
      id="main"
      tabIndex={-1}
      className="ops-workspace"
      dir={ar ? "rtl" : "ltr"}
      lang={ar ? "ar" : "en"}
    >
      <header className="ops-header">
        <a href="/staff" className="wordmark">
          Trayza<span>{t("Venue operations", "إدارة القاعة")}</span>
        </a>
        <Button variant="ghost" onClick={() => setAr(!ar)}>
          {ar ? "English" : "العربية"}
        </Button>
      </header>
      <div className="ops-content">
        <p className="eyebrow">{t("SERVICE DESK", "مكتب الخدمة")}</p>
        <h1>
          {t("Keep every kitchen in sync.", "متابعة كل مطبخ في مكان واحد.")}
        </h1>
        <div className="ops-actions">
          <Field label={t("Venue", "القاعة")}>
            <select value={venue} onChange={(e) => setVenue(e.target.value)}>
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
          <Button variant="secondary" onClick={() => void refresh()}>
            {t("Refresh", "تحديث")}
          </Button>
          <a href="/settlements">
            {t("Settlements and refunds", "التسويات والاستردادات")}
          </a>
          <a href="/payments">{t("Restaurant payment setup", "إعداد دفع المطعم")}</a>
          <a href="/routing">{t("Kitchen connections", "اتصالات المطابخ")}</a>
        </div>
        {error && (
          <p role="alert" className="ui-banner">
            {t(
              "Unable to complete this request. Check your connection, permissions and current record before retrying.",
              "تعذر إكمال الطلب. تحقق من الاتصال والصلاحيات والسجل الحالي قبل إعادة المحاولة.",
            )}{" "}
            <a href="/staff">{t("Sign in", "تسجيل الدخول")}</a>
          </p>
        )}
        {notice && (
          <p role="status">{t("Change recorded.", "تم تسجيل التغيير.")}</p>
        )}
        <nav
          className="ops-actions"
          aria-label={t("Operations views", "أقسام الإدارة")}
        >
          {[
            ["orders", "Live orders", "الطلبات المباشرة"],
            ["vendors", "Vendors", "المطاعم"],
            ["metrics", "Pilot metrics", "مؤشرات التجربة"],
            ["health", "Health and requests", "الحالة والطلبات"],
            ["audit", "Audit history", "سجل التدقيق"],
          ].map(([id, en, a]) => (
            <Button
              key={id}
              variant={tab === id ? "primary" : "secondary"}
              aria-pressed={tab === id}
              onClick={() => setTab(id)}
            >
              {t(en, a)}
            </Button>
          ))}
        </nav>
        {!data && !error && (
          <p role="status">
            {t("Loading service desk…", "جارٍ تحميل مكتب الخدمة…")}
          </p>
        )}
        {data && tab === "orders" && (
          <>
            <div className="ops-actions">
              <Field
                label={t(
                  "Search order, table or kitchen",
                  "البحث بالطلب أو الطاولة أو المطبخ",
                )}
              >
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </Field>
              <Field label={t("Vendor", "المطعم")}>
                <select
                  value={vendor}
                  onChange={(e) => setVendor(e.target.value)}
                >
                  <option value="">{t("All vendors", "كل المطاعم")}</option>
                  {data.vendors.map((v: any) => (
                    <option key={v.id} value={v.id}>
                      {ar ? v.name_ar : v.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t("Status", "الحالة")}>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option value="">{t("All statuses", "كل الحالات")}</option>
                  {[
                    "NEW",
                    "ACCEPTED",
                    "PREPARING",
                    "READY",
                    "OUT_FOR_TABLE_DELIVERY",
                    "COMPLETED",
                    "REJECTED",
                    "CANCELLED",
                  ].map((s) => (
                    <option key={s} value={s}>
                      {stateLabel(s, ar)}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <p>
              {t(
                "Open orders from all dates, plus orders paid on the selected service date.",
                "الطلبات المفتوحة من جميع التواريخ والطلبات المدفوعة في تاريخ الخدمة المحدد.",
              )}
            </p>
            {!orders.length && (
              <Card>
                <h2>{t("No matching orders", "لا توجد طلبات مطابقة")}</h2>
              </Card>
            )}
            <div className="operations-grid">
              <Pagination page={paging.page} total={data.pagination.total} onChange={paging.setPage} ar={ar} disabled={busy} />
              {orders.map((o: any) => (
                <Card key={o.id}>
                  <div className="ops-actions">
                    <h2>
                      #{o.number} · {ar ? o.table_label_ar : o.table_label}
                    </h2>
                    <Badge>{stateLabel(o.status, ar)}</Badge>
                  </div>
                  <p>
                    {new Date(o.paid_at).toLocaleString(
                      ar ? "ar-AE" : "en-AE",
                      { timeZone: "Asia/Dubai" },
                    )}
                  </p>
                  {admin && o.fulfillment === "table_delivery" && (
                    <Button
                      variant="secondary"
                      onClick={() =>
                        open(
                          {
                            command: {
                              action: "table",
                              master_id: o.id,
                              version: o.version,
                            },
                          },
                          { table_id: o.table_id },
                        )
                      }
                    >
                      {t("Correct table", "تصحيح الطاولة")}
                    </Button>
                  )}
                  {o.vendors.map((v: any) => (
                    <section key={v.id}>
                      <h3>
                        {ar ? v.name_ar : v.name} · {stateLabel(v.status, ar)}
                      </h3>
                      <ul>
                        {v.lines.map((l: any) => (
                          <li key={l.line_id}>
                            {l.quantity} × {ar ? l.name_ar : l.name}
                            {l.notes && <p>{l.notes}</p>}
                          </li>
                        ))}
                      </ul>
                      {admin &&
                        ![
                          "DELIVERED",
                          "COLLECTED",
                          "REJECTED",
                          "CANCELLED",
                        ].includes(v.status) && (
                          <Button
                            variant="ghost"
                            onClick={() =>
                              open(
                                { kind: "transition", order: v },
                                { status: "CANCELLED" },
                              )
                            }
                          >
                            {t("Correct order status", "تصحيح حالة الطلب")}
                          </Button>
                        )}
                    </section>
                  ))}
                </Card>
              ))}
            </div>
          </>
        )}
        {data && tab === "vendors" && (
          <>
            <div className="ops-actions">
              {admin && (
                <Button
                  onClick={() =>
                    open(
                      { kind: "create" },
                      {
                        name: "",
                        name_ar: "",
                        email: "",
                        position: 0,
                        contract_reference: "",
                        theme: "fresh",
                      },
                    )
                  }
                >
                  {t("Add vendor", "إضافة مطعم")}
                </Button>
              )}
              <a href="/menu-management">
                {t("Menus and opening hours", "القوائم وساعات العمل")}
              </a>
              <a href="/staff#team">{t("Invite staff", "دعوة الموظفين")}</a>
              <a href="/payments">
                {t("Commission and payment settings", "إعدادات العمولة والدفع")}
              </a>
            </div>
            <div className="operations-grid">
              <PaginatedList items={data.vendors} ar={ar} resetKey={venue} render={(v: any) => (
                <Card key={v.id}>
                  <h2>{ar ? v.name_ar : v.name}</h2>
                  <Badge tone={v.active ? "success" : "warning"}>
                    {v.active ? t("Active", "نشط") : t("Suspended", "موقوف")}
                  </Badge>
                  <p>
                    {v.contract_reference ||
                      t("No contract reference", "لا يوجد مرجع للعقد")}
                  </p>
                  {admin && (
                    <Button
                      variant="secondary"
                      onClick={() =>
                        open(
                          { command: { action: "vendor", vendor_id: v.id } },
                          {
                            active: v.active,
                            position: v.position || 0,
                            version: v.version || 0,
                            contract_reference: v.contract_reference || "",
                            contact_email: v.contact_email || "",
                          },
                        )
                      }
                    >
                      {t("Manage vendor", "إدارة المطعم")}
                    </Button>
                  )}
                </Card>
              )} />
            </div>
          </>
        )}
        {data && tab === "metrics" && (
          <>
            {admin && <AnalyticsPanel venue={venue} date={date} ar={ar} />}
            <div className="operations-grid">
              {[
                [t("Paid orders", "الطلبات المدفوعة"), data.metrics.orders],
                [
                  t("Multi-vendor orders", "طلبات متعددة المطاعم"),
                  `${data.metrics.multi_vendor_orders} / ${data.metrics.orders}`,
                ],
                [
                  t(
                    "Correctly routed kitchen orders",
                    "طلبات المطبخ الموجهة بشكل صحيح",
                  ),
                  `${data.metrics.routed_orders} / ${data.metrics.vendor_orders}`,
                ],
                [
                  t(
                    "Median scan to payment · seconds",
                    "وسيط المسح إلى الدفع · ثانية",
                  ),
                  data.metrics.scan_seconds,
                ],
                [
                  t(
                    "Median acknowledgement · seconds",
                    "وسيط قبول الطلب · ثانية",
                  ),
                  data.metrics.acknowledgement_seconds,
                ],
                [
                  t("Median preparation · seconds", "وسيط التحضير · ثانية"),
                  data.metrics.preparation_seconds,
                ],
                [
                  t(
                    "Orders with staff corrections",
                    "طلبات صُححت بواسطة الموظفين",
                  ),
                  data.metrics.manual_corrections,
                ],
                [
                  t("Technical payment success · %", "نجاح الدفع التقني · ٪"),
                  data.metrics.payment_technical_success_percent,
                ],
              ].map(([label, value]) => (
                <Card key={String(label)}>
                  <h2>{label}</h2>
                  <strong className="metric-value">
                    {value === null
                      ? t("No observations", "لا توجد قياسات")
                      : typeof value === "number"
                        ? Math.round(value)
                        : value}
                  </strong>
                </Card>
              ))}
            </div>
            <Card>
              <h2>{t("Payment attempts", "محاولات الدفع")}</h2>
              <PaginatedList items={data.metrics.payment_attempts} ar={ar} resetKey={venue} render={(p: any) => (
                <p key={p.status}>
                  {p.status}: {p.count}
                </p>
              )} />
              <p>
                {t(
                  "Technical success compares captured and verified failed attempts, excluding issuer declines. Pending and cancelled attempts are shown separately. Uptime requires external monitoring.",
                  "يقارن النجاح التقني المدفوعات المؤكدة والمحاولات الفاشلة المتحقق منها باستثناء رفض البنك. تظهر المحاولات المعلقة والملغاة منفصلة. يتطلب التوافر مراقبة خارجية.",
                )}
              </p>
              <a href="/settlements">
                {t("Financial source records", "السجلات المالية الأصلية")}
              </a>
            </Card>
          </>
        )}
        {data && tab === "health" && (
          <>
            <div className="operations-grid">
              <Card>
                <h2>{t("Pilot configuration", "إعداد التجربة")}</h2>
                <p>
                  {t(
                    "Active vendors (target 3–5)",
                    "المطاعم النشطة (الهدف ٣–٥)",
                  )}
                  : {data.health.active_vendors}
                </p>
                <p>
                  {t(
                    "Active tables (target 20–40)",
                    "الطاولات النشطة (الهدف ٢٠–٤٠)",
                  )}
                  : {data.health.active_tables}
                </p>
                <p>
                  {t("Payment provider", "مزود الدفع")}:{" "}
                  {data.health.payment
                    ? `${data.health.payment.provider} · ${data.health.payment.mode}`
                    : t("Not configured", "غير مهيأ")}
                </p>
                <p>
                  {t(
                    "Kitchens without a current heartbeat",
                    "مطابخ دون اتصال حديث",
                  )}
                  : {data.health.offline_vendors.length}
                </p>
                <p>
                  {t("Email / SMS configured", "تهيئة البريد / الرسائل النصية")}
                  : {String(data.health.email_configured)} /{" "}
                  {String(data.health.sms_configured)}
                </p>
                <ul>
                  {[
                    [
                      t(
                        "Real venue identity and support",
                        "هوية القاعة وبيانات الدعم الفعلية",
                      ),
                      data.health.venue_identity_complete
                        ? t("Configured", "مهيأ")
                        : t("Incomplete", "غير مكتمل"),
                    ],
                    [t("Menus awaiting independent approval", "قوائم تنتظر اعتماداً مستقلاً"), data.health.vendors_without_menu_approval?.length ?? 0],
                    [t("Imported references awaiting review", "مراجع مستوردة تنتظر المراجعة"), data.health.pending_import_references ?? 0],
                    [t("Live merchant configured (acceptance testing still required)", "تهيئة التاجر الفعلي (اختبار القبول ما زال مطلوباً)"), data.health.live_payment_configured ? t("Configured", "مهيأ") : t("Incomplete", "غير مكتمل")],
                    [
                      t(
                        "Vendors without available products",
                        "مطاعم دون منتجات متاحة",
                      ),
                      data.health.vendors_without_available_products.length,
                    ],
                    [
                      t("Tables without active QR", "طاولات دون رمز فعال"),
                      data.health.tables_without_active_qr,
                    ],
                    [
                      t(
                        "Payments requiring investigation",
                        "مدفوعات تحتاج إلى مراجعة",
                      ),
                      data.health.unresolved_payments,
                    ],
                    [
                      t(
                        "Paid orders awaiting ledger posting",
                        "طلبات مدفوعة تنتظر القيد المالي",
                      ),
                      data.health.unposted_paid_orders,
                    ],
                    [
                      t("Failed kitchen routes", "طلبات فشل توجيهها"),
                      data.health.failed_kitchen_routes,
                    ],
                  ].map(([label, value]) => (
                    <li key={String(label)}>
                      {label}: {value}
                    </li>
                  ))}
                </ul>
                {admin && (
                  <Button
                    onClick={() =>
                      open({ command: { action: "settings" } }, data.settings)
                    }
                  >
                    {t(
                      "Notification and timing settings",
                      "إعدادات الإشعارات والتوقيت",
                    )}
                  </Button>
                )}
                {access?.platform_verified && (
                  <Button
                    variant="secondary"
                    onClick={() =>
                      open(
                        { command: { action: "venue_status" } },
                        { active: !data.venue_active },
                      )
                    }
                  >
                    {data.venue_active
                      ? t("Suspend venue", "إيقاف القاعة")
                      : t("Activate venue", "تفعيل القاعة")}
                  </Button>
                )}
              </Card>
              <Card>
                <h2>{t("Refund requests", "طلبات الاسترداد")}</h2>
                {!data.requests.length && (
                  <p>{t("No open requests", "لا توجد طلبات مفتوحة")}</p>
                )}
                <PaginatedList items={data.requests} ar={ar} resetKey={venue} render={(r: any) => (
                  <section key={r.id}>
                    <p>{r.reason}</p>
                    <p>{r.vendor_order_id}</p>
                    <a href="/settlements">
                      {t("Review refund", "مراجعة الاسترداد")}
                    </a>
                    {admin && (
                      <Button
                        variant="ghost"
                        onClick={() =>
                          open({
                            command: { action: "resolve_request", id: r.id },
                          })
                        }
                      >
                        {t("Record resolution", "تسجيل الحل")}
                      </Button>
                    )}
                  </section>
                )} />
              </Card>
              <Card>
                <h2>{t("Delivery issues", "مشكلات التوصيل")}</h2>
                {!data.issues.length && (
                  <p>{t("No open issues", "لا توجد مشكلات مفتوحة")}</p>
                )}
                <PaginatedList items={data.issues} ar={ar} resetKey={venue} render={(r: any) => (
                  <section key={r.id}>
                    <p>{r.reason}</p>
                    {admin && (
                      <Button
                        variant="ghost"
                        onClick={() =>
                          open({
                            command: { action: "resolve_issue", id: r.id },
                          })
                        }
                      >
                        {t("Resolve issue", "حل المشكلة")}
                      </Button>
                    )}
                  </section>
                )} />
              </Card>
            </div>
            {[
              [
                "notifications",
                t("Notifications awaiting delivery", "إشعارات بانتظار الإرسال"),
                "retry_notification",
              ],
              [
                "webhooks",
                t("Failed payment events", "أحداث الدفع الفاشلة"),
                "retry_webhook",
              ],
            ].map(([key, label, action]) => (
              <Card key={key}>
                <h2>{label}</h2>
                {!data[key].length && (
                  <p>{t("No pending failures", "لا توجد أعطال معلقة")}</p>
                )}
                <PaginatedList items={data[key]} ar={ar} resetKey={venue} render={(n: any) => (
                  <div className="ops-actions" key={n.id}>
                    <span>
                      {n.channel || t("Payment event", "حدث دفع")} · {n.status}{" "}
                      · {n.attempts}
                    </span>
                    {admin && n.status === "failed" && (
                      <Button
                        variant="secondary"
                        onClick={() => open({ command: { action, id: n.id } })}
                      >
                        {t("Retry", "إعادة المحاولة")}
                      </Button>
                    )}
                  </div>
                )} />
              </Card>
            ))}
          </>
        )}
        {data && tab === "audit" && (
          <Card>
            <h2>{t("Latest 100 audited actions", "آخر ١٠٠ إجراء مسجل")}</h2>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      t("Time", "الوقت"),
                      t("Action", "الإجراء"),
                      t("Actor", "المنفذ"),
                      t("Reason", "السبب"),
                    ].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <PaginatedList items={data.audit} ar={ar} resetKey={venue} tableColumns={4} render={(a: any) => (
                    <tr key={a.id}>
                      <td>
                        {new Date(a.created_at).toLocaleString(
                          ar ? "ar-AE" : "en-AE",
                          { timeZone: "Asia/Dubai" },
                        )}
                      </td>
                      <td>{a.event}</td>
                      <td>{a.actor_id}</td>
                      <td>{a.reason}</td>
                    </tr>
                  )} />
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
      {dialog && (
        <Dialog
          open
          title={t("Review operational change", "مراجعة التغيير التشغيلي")}
          closeLabel={t("Close", "إغلاق")}
          onClose={() => !busy && setDialog(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            {dialog.kind === "create" && (
              <>
                {input("name", t("Vendor name", "اسم المطعم"))}
                {input(
                  "name_ar",
                  t("Arabic vendor name", "اسم المطعم بالعربية"),
                )}
                {input("email", t("Vendor email", "بريد المطعم"), "email")}
                <Field label={t("Restaurant theme", "تصميم المطعم")}><select value={values.theme || "fresh"} onChange={(e) => setValues({ ...values, theme: e.target.value })}><option value="fresh">Fresh · نضارة</option><option value="street">Street · ستريت</option><option value="signature">Signature · سيغنتشر</option><option value="cafe">Café · كافيه</option></select></Field>
                {input(
                  "contract_reference",
                  t("Contract reference", "مرجع العقد"),
                  "text",
                  { required: false },
                )}
                {input(
                  "position",
                  t("Display position", "ترتيب العرض"),
                  "number",
                  { min: 0, max: 100 },
                )}
                <p>
                  {t(
                    "The new menu starts closed. Add products and invite staff before opening.",
                    "تبدأ القائمة الجديدة مغلقة. أضف المنتجات وادعُ الموظفين قبل الفتح.",
                  )}
                </p>
              </>
            )}
            {dialog.command?.action === "vendor" && (
              <>
                {input(
                  "contact_email",
                  t("Contact email", "بريد التواصل"),
                  "email",
                )}
                {input(
                  "contract_reference",
                  t("Contract reference", "مرجع العقد"),
                  "text",
                  { required: false },
                )}
                {input(
                  "position",
                  t("Display position", "ترتيب العرض"),
                  "number",
                  { min: 0, max: 100 },
                )}
                <label>
                  <input
                    type="checkbox"
                    checked={values.active}
                    onChange={(e) =>
                      setValues({ ...values, active: e.target.checked })
                    }
                  />
                  {t("Vendor active", "المطعم نشط")}
                </label>
                <p>
                  {t(
                    "Open orders must be completed before suspension. Use the menu pause control during service.",
                    "يجب إكمال الطلبات المفتوحة قبل الإيقاف. استخدم إيقاف استقبال الطلبات أثناء الخدمة.",
                  )}
                </p>
              </>
            )}
            {dialog.command?.action === "table" && (
              <Field label={t("New table", "الطاولة الجديدة")}>
                <select
                  value={values.table_id}
                  onChange={(e) =>
                    setValues({ ...values, table_id: e.target.value })
                  }
                >
                  {data.tables.map((t: any) => (
                    <option key={t.id} value={t.id}>
                      {ar ? t.label_ar : t.label}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            {dialog.kind === "transition" && (
              <>
                <Field label={t("Next status", "الحالة التالية")}>
                  <select
                    value={values.status}
                    onChange={(e) => setValues({ status: e.target.value })}
                  >
                    {[
                      "ACCEPTED",
                      "PREPARING",
                      "READY",
                      "COLLECTED",
                      "DELIVERED",
                      "CANCELLED",
                    ].map((s) => (
                      <option key={s} value={s}>
                        {stateLabel(s, ar)}
                      </option>
                    ))}
                  </select>
                </Field>
                <p>
                  {t(
                    "Only valid transitions are accepted. Cancellation does not refund payment; process the refund in Settlements.",
                    "تقبل الانتقالات الصالحة فقط. الإلغاء لا يعيد الدفع؛ عالج الاسترداد في التسويات.",
                  )}
                </p>
              </>
            )}
            {dialog.command?.action === "settings" && (
              <>
                {input(
                  "alert_email",
                  t("Operator alert email", "بريد تنبيهات المشغل"),
                  "email",
                  { required: false },
                )}
                <details>
                  <summary>
                    {t("Notification text templates", "قوالب نصوص الإشعارات")}
                  </summary>
                  <p>
                    {t(
                      "Leave blank to use the bilingual default. Available placeholders:",
                      "اتركه فارغاً لاستخدام النص الافتراضي. المتغيرات المتاحة:",
                    )}{" "}
                    <code>
                      {
                        "{{order_number}} {{vendor_name}} {{total_amount}} {{refund_amount}}"
                      }
                    </code>
                  </p>
                  {[
                    "confirmation",
                    "ready",
                    "rejected",
                    "refund_requested",
                    "refund_succeeded",
                    "refund_failed",
                  ].map((kind) => (
                    <fieldset key={kind}>
                      <legend>
                        {
                          (
                            {
                              confirmation: t("Confirmation", "تأكيد الطلب"),
                              ready: t("Ready", "جاهز"),
                              rejected: t("Rejected", "مرفوض"),
                              refund_requested: t(
                                "Refund requested",
                                "طلب استرداد",
                              ),
                              refund_succeeded: t(
                                "Refund confirmed",
                                "تأكيد الاسترداد",
                              ),
                              refund_failed: t(
                                "Refund failed",
                                "فشل الاسترداد",
                              ),
                            } as Record<string, string>
                          )[kind]
                        }
                      </legend>
                      {["en", "ar"].map((lang) => (
                        <Field
                          key={lang}
                          label={
                            lang === "ar"
                              ? t("Arabic text", "النص العربي")
                              : t("English text", "النص الإنجليزي")
                          }
                        >
                          <textarea
                            maxLength={1000}
                            dir={lang === "ar" ? "rtl" : "ltr"}
                            value={
                              values.notification_templates?.[kind]?.[lang] ||
                              ""
                            }
                            onChange={(e) =>
                              setValues({
                                ...values,
                                notification_templates: {
                                  ...values.notification_templates,
                                  [kind]: {
                                    en: "",
                                    ar: "",
                                    ...values.notification_templates?.[kind],
                                    [lang]: e.target.value,
                                  },
                                },
                              })
                            }
                          />
                        </Field>
                      ))}
                    </fieldset>
                  ))}
                </details>
                {[
                  ["email_receipts", "Email receipts", "إيصالات البريد"],
                  ["sms_updates", "SMS updates", "تحديثات الرسائل النصية"],
                  ["browser_updates", "Browser alerts", "تنبيهات المتصفح"],
                ].map(([key, en, a]) => (
                  <label key={key}>
                    <input
                      type="checkbox"
                      checked={values[key]}
                      onChange={(e) =>
                        setValues({ ...values, [key]: e.target.checked })
                      }
                    />
                    {t(en, a)}
                  </label>
                ))}
                {input(
                  "acknowledgement_seconds",
                  t(
                    "Acknowledgement threshold · seconds",
                    "حد قبول الطلب · ثانية",
                  ),
                  "number",
                  { min: 15, max: 600 },
                )}
                {input(
                  "late_seconds",
                  t("Late-order grace · seconds", "مهلة تأخر الطلب · ثانية"),
                  "number",
                  { min: 60, max: 3600 },
                )}
                {input(
                  "offline_seconds",
                  t("Offline threshold · seconds", "حد انقطاع الاتصال · ثانية"),
                  "number",
                  { min: 20, max: 600 },
                )}
              </>
            )}
            {dialog.command?.action === "venue_status" && (
              <p>
                {t(
                  "Suspending the venue blocks guest ordering and venue staff access. Complete open orders first.",
                  "إيقاف القاعة يمنع طلبات الضيوف ودخول موظفي القاعة. أكمل الطلبات المفتوحة أولاً.",
                )}
              </p>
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
              {busy
                ? t("Saving…", "جارٍ الحفظ…")
                : t("Confirm change", "تأكيد التغيير")}
            </Button>
          </form>
        </Dialog>
      )}
    </main>
  );
}
