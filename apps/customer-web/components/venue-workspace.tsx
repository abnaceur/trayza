"use client";
import { PaginatedList } from "./pagination";
import { nameFor } from "../lib/menu-types";
import { useHallLanguage } from "./use-hall-language";
import BrandingFields from "./branding-fields";
import { qrPrintDocument } from "../lib/qr-print";
import { useEffect, useState, type FormEvent } from "react";
import { Button, Badge, Card, Dialog, Field } from "@hall/ui";
type Zone = {
  id: string;
  name: string;
  name_ar: string;
  active: boolean;
  version: number;
};
type Table = {
  id: string;
  zone_id: string;
  label: string;
  label_ar: string;
  active: boolean;
  version: number;
};
type Qr = {
  id: string;
  table_id: string;
  url: string;
  image: string;
  expires_at: string | null;
  last_scan_at: string | null;
  scan_count: number;
};
type Profile = {
  logo_asset_id?: string | null;
  accent_color?: string;
  allowed_vat_bps?: number[];
  price_tax_mode?: "either" | "included" | "excluded";
  version: number;
  name_ar: string;
  address: string;
  address_ar: string;
  support_email: string;
  tax_registration_number: string;
  ordering_open: boolean;
  closure_message: string;
  table_delivery: boolean;
  pickup: boolean;
  hours: Record<string, { open: string; close: string }[]>;
};
type Workspace = {
  logo_url?: string | null;
  venue: { id: string; name: string };
  profile: Profile;
  zones: Zone[];
  tables: Table[];
  qr: Qr[];
};
const call = async (operation: string, body: Record<string, unknown> = {}) => {
  const r = await fetch(`/api/staff/${operation}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
};
export default function VenueWorkspace() {
  const [qrFormat, setQrFormat] = useState<"tent" | "sticker">("tent");
  const [ar, setAr] = useHallLanguage(),
    [venues, setVenues] = useState<{ id: string; name: string }[]>([]),
    [venueId, setVenueId] = useState("");
  const [data, setData] = useState<Workspace | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [tab, setTab] = useState<"tables" | "zones" | "settings">("tables"),
    [filter, setFilter] = useState("");
  const [edit, setEdit] = useState<{
      type: "table" | "zone";
      row?: Table | Zone;
    } | null>(null),
    [qrAction, setQrAction] = useState<{
      type: "qr.rotate" | "qr.revoke";
      table: Table;
    } | null>(null);
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  useEffect(() => {
    void call("access")
      .then((a) => {
        const allowed = a.venues.filter(
          (v: { id: string }) =>
            a.platform_verified ||
            a.assignments.some(
              (s: { role: string; venueId: string }) =>
                s.role === "venue_admin" && s.venueId === v.id,
            ),
        );
        setVenues(allowed);
        const requested = new URLSearchParams(window.location.search).get("venue_id");
        setVenueId(allowed.find((v: { id: string }) => v.id === requested)?.id || allowed[0]?.id || "");
        if (!allowed.length) setError("403");
      })
      .catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    document.documentElement.lang = ar ? "ar" : "en";
    document.documentElement.dir = ar ? "rtl" : "ltr";
  }, [ar]);
  const refresh = async () => {
    if (venueId) setData(await call("venue", { venue_id: venueId }));
  };
  useEffect(() => {
    setData(null);
    if (venueId) void refresh().catch((e) => setError(e.message));
  }, [venueId]);
  const save = async (command: Record<string, unknown>, reason: string) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await call("venue-save", {
        venue_id: venueId,
        key: crypto.randomUUID(),
        reason,
        command,
      });
      await refresh();
      setEdit(null);
      setQrAction(null);
      setNotice("saved");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const submitEdit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!edit) return;
    const f = new FormData(e.currentTarget);
    const fields =
      edit.type === "zone"
        ? { name: f.get("name"), name_ar: f.get("name_ar") }
        : {
            label: f.get("name"),
            label_ar: f.get("name_ar"),
            zone_id: f.get("zone"),
          };
    void save(
      {
        type: edit.type,
        ...(edit.row ? { id: edit.row.id, version: edit.row.version } : {}),
        ...fields,
        active: f.get("active") === "on",
      },
      String(f.get("reason")),
    );
  };
  const usable = (table: Table, qr: Qr) =>
    table.active &&
    data?.zones.some((z) => z.id === table.zone_id && z.active) &&
    (!qr.expires_at || new Date(qr.expires_at) > new Date());
  const download = async () => {
    if (!data) return;
    let logo: string | undefined;
    if (data.logo_url) {
      try {
        const response = await fetch(data.logo_url);
        if (!response.ok) throw new Error("LOGO");
        const bytes = new Uint8Array(await response.arrayBuffer()); let binary = ""; for (const byte of bytes) binary += String.fromCharCode(byte);
        logo = `data:image/webp;base64,${btoa(binary)}`;
      } catch { setError(t("Logo could not be loaded. Retry before printing.", "تعذر تحميل الشعار. حاول مجدداً قبل الطباعة.")); return; }
    }
    const html = qrPrintDocument({ logo, venue: data.venue.name, venueAr: data.profile.name_ar, accent: data.profile.accent_color, format: qrFormat,
      cards: data.tables.flatMap((table) => { const q = data.qr.find((q) => q.table_id === table.id && usable(table, q)); return q ? [{ label: table.label, labelAr: table.label_ar, image: q.image, url: q.url }] : []; }),
    });
    const url = URL.createObjectURL(
      new Blob([html], { type: "text/html;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "trayza-table-qr-cards.html";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <main
      id="main"
      tabIndex={-1}
      className="ops-workspace"
      lang={ar ? "ar" : "en"}
      dir={ar ? "rtl" : "ltr"}
    >
      <header className="ops-header">
        <a className="wordmark" href="/staff">
          Trayza<span> · {t("Venue workspace", "إدارة القاعة")}</span>
        </a>
        <Button variant="secondary" onClick={() => setAr(!ar)}>
          {ar ? "English" : "العربية"}
        </Button>
      </header>
      <div className="ops-heading">
        <div>
          <p className="eyebrow">{t("VENUE OPERATIONS", "تشغيل القاعة")}</p>
          <h1>{t("A place for every guest.", "مكان لكل ضيف.")}</h1>
          <p>
            {t(
              "Manage your venue, seating and table QR codes.",
              "إدارة القاعة ومناطق الجلوس ورموز الطاولات.",
            )}
          </p>
        </div>
        {venues.length > 0 && (
          <Field label={t("Venue", "القاعة")}>
            <select
              value={venueId}
              onChange={(e) => setVenueId(e.target.value)}
            >
              {venues.map((v) => (
                <option key={v.id} value={v.id}>
                  {nameFor(v, ar)}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>
      {error && (
        <div className="ui-banner" role="alert">
          {t(
            error === "401" || error === "403"
              ? "Sign in with a verified venue administrator account to continue."
              : error === "409"
                ? "This record changed. Refresh before trying again."
                : "We couldn’t save or load your changes. Check the fields and retry.",
            error === "401" || error === "403"
              ? "سجّل الدخول بحساب مدير قاعة موثق للمتابعة."
              : error === "409"
                ? "تم تغيير السجل. حدّث الصفحة قبل المحاولة."
                : "تعذر حفظ التغييرات أو تحميلها. تحقق من الحقول وحاول مجدداً.",
          )}{" "}
          <a href="/staff">{t("Staff sign in", "دخول الموظفين")}</a>
          <Button
            variant="ghost"
            onClick={() =>
              void refresh()
                .then(() => setError(""))
                .catch((e) => setError(e.message))
            }
          >
            {t("Refresh", "تحديث")}
          </Button>
        </div>
      )}
      {notice && (
        <p role="status">{t("Changes saved.", "تم حفظ التغييرات.")}</p>
      )}
      {!data && !error ? (
        <p role="status">
          {t("Loading your workspace…", "جارٍ تحميل مساحة العمل…")}
        </p>
      ) : (
        data && (
          <>
            <nav
              className="ops-tabs"
              aria-label={t("Venue sections", "أقسام القاعة")}
            >
              {(["tables", "zones", "settings"] as const).map((x, i) => (
                <Button
                  key={x}
                  variant={tab === x ? "primary" : "ghost"}
                  aria-pressed={tab === x}
                  onClick={() => setTab(x)}
                >
                  {
                    [
                      t("Tables & QR codes", "الطاولات والرموز"),
                      t("Seating zones", "مناطق الجلوس"),
                      t("Venue settings", "إعدادات القاعة"),
                    ][i]
                  }
                </Button>
              ))}
            </nav>
            {tab === "tables" && (
              <>
                <div className="ops-toolbar">
                  <Field label={t("Find a table", "البحث عن طاولة")}>
                    <input
                      value={filter}
                      onChange={(e) => setFilter(e.target.value)}
                      placeholder={t("Table name", "اسم الطاولة")}
                    />
                  </Field>
                  <Button
                    variant="secondary"
                    onClick={download}
                    disabled={
                      !data.qr.some((q) =>
                        data.tables.some(
                          (table) =>
                            table.id === q.table_id && usable(table, q),
                        ),
                      )
                    }
                  >
                    {t("Download printable cards", "تنزيل بطاقات للطباعة")}
                  </Button>
                  <Field label={t("QR print design", "تصميم طباعة الرمز")}><select value={qrFormat} onChange={(e) => setQrFormat(e.target.value as "tent" | "sticker")}><option value="tent">{t("A6 table tent", "بطاقة طاولة A6")}</option><option value="sticker">{t("Table sticker", "ملصق الطاولة")}</option></select></Field>
                  <Button
                    onClick={() => setEdit({ type: "table" })}
                    disabled={!data.zones.some((z) => z.active)}
                  >
                    {t("Add table", "إضافة طاولة")}
                  </Button>
                </div>
                {!data.zones.length && (
                  <p>
                    {t("Add a seating zone first.", "أضف منطقة جلوس أولاً.")}
                  </p>
                )}
                <div className="table-grid">
                  <PaginatedList items={data.tables
                    .filter((table) =>
                      `${table.label} ${table.label_ar}`
                        .toLowerCase()
                        .includes(filter.toLowerCase()),
                    )} ar={ar} resetKey={filter} render={(table) => {
                      const q = data.qr.find((q) => q.table_id === table.id),
                        zone = data.zones.find((z) => z.id === table.zone_id);
                      return (
                        <Card key={table.id}>
                          <div className="table-card-heading">
                            <h2>{ar ? table.label_ar : table.label}</h2>
                            <Badge tone={table.active ? "success" : "warning"}>
                              {t(
                                table.active ? "Active" : "Inactive",
                                table.active ? "نشطة" : "غير نشطة",
                              )}
                            </Badge>
                          </div>
                          <p>{ar ? zone?.name_ar : zone?.name}</p>
                          {q && usable(table, q) ? (
                            <a href={q.url} target="_blank" rel="noreferrer">
                              <img
                                className="table-qr"
                                src={q.image}
                                alt={t(
                                  `QR for ${table.label}`,
                                  `رمز ${table.label_ar}`,
                                )}
                              />
                            </a>
                          ) : (
                            <div className="qr-placeholder">
                              {t("No active QR code", "لا يوجد رمز نشط")}
                            </div>
                          )}
                          <p className="muted">
                            {q
                              ? t(
                                  `${q.scan_count} resolutions · Last: ${q.last_scan_at ? new Date(q.last_scan_at).toLocaleString("en-AE", { timeZone: "Asia/Dubai" }) : "Never"}`,
                                  `${q.scan_count} عملية فتح · آخر مرة: ${q.last_scan_at ? new Date(q.last_scan_at).toLocaleString("ar-AE", { timeZone: "Asia/Dubai" }) : "لم يُفتح"}`,
                                )
                              : t(
                                  "Create a QR code to connect this table.",
                                  "أنشئ رمزاً لربط هذه الطاولة.",
                                )}
                          </p>
                          <div className="ops-actions">
                            <Button
                              variant="secondary"
                              onClick={() =>
                                setEdit({ type: "table", row: table })
                              }
                            >
                              {t("Edit", "تعديل")}
                            </Button>
                            <Button
                              variant="secondary"
                              disabled={!table.active}
                              onClick={() =>
                                setQrAction({ type: "qr.rotate", table })
                              }
                            >
                              {q
                                ? t("Replace QR", "استبدال الرمز")
                                : t("Create QR", "إنشاء رمز")}
                            </Button>
                            {q && (
                              <Button
                                variant="danger"
                                onClick={() =>
                                  setQrAction({ type: "qr.revoke", table })
                                }
                              >
                                {t("Revoke", "إلغاء الرمز")}
                              </Button>
                            )}
                          </div>
                        </Card>
                      );
                    }} />
                </div>
              </>
            )}
            {tab === "zones" && (
              <>
                <div className="ops-toolbar">
                  <h2>{t("Seating zones", "مناطق الجلوس")}</h2>
                  <Button onClick={() => setEdit({ type: "zone" })}>
                    {t("Add zone", "إضافة منطقة")}
                  </Button>
                </div>
                <div className="table-grid">
                  <PaginatedList items={data.zones} ar={ar} resetKey={filter} render={(zone) => (
                    <Card key={zone.id}>
                      <h2>{ar ? zone.name_ar : zone.name}</h2>
                      <p>
                        {t(
                          zone.active
                            ? "Open for seating"
                            : "Inactive — table codes unavailable",
                          zone.active
                            ? "متاحة للجلوس"
                            : "غير نشطة — رموز الطاولات غير متاحة",
                        )}
                      </p>
                      <Button
                        variant="secondary"
                        onClick={() => setEdit({ type: "zone", row: zone })}
                      >
                        {t("Edit zone", "تعديل المنطقة")}
                      </Button>
                    </Card>
                  )} />
                </div>
              </>
            )}
            {tab === "settings" && (
              <Card>
                <form
                  className="ops-form"
                  key={data.profile.version}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget),
                      hours: Profile["hours"] = {};
                    for (let day = 0; day < 7; day++) {
                      const open = String(f.get(`open-${day}`) || ""),
                        close = String(f.get(`close-${day}`) || "");
                      hours[String(day)] =
                        open && close ? [{ open, close }] : [];
                    }
                    void save(
                      {
                        type: "profile",
                        allowed_vat_bps: [
                          ...(f.get("allow_zero") ? [0] : []),
                          ...(f.get("allow_standard") ? [500] : []),
                        ],
                        price_tax_mode: f.get("price_tax_mode"),
                        version: data.profile.version,
                        logo_asset_id: f.get("logo_asset_id") || null,
                        accent_color: f.get("accent_color"),
                        name: f.get("name"),
                        name_ar: f.get("name_ar"),
                        address: f.get("address"),
                        address_ar: f.get("address_ar"),
                        support_email: f.get("support_email"),
                        tax_registration_number: f.get("trn"),
                        ordering_open: f.get("ordering_open") === "on",
                        closure_message: f.get("closure_message"),
                        table_delivery: f.get("table_delivery") === "on",
                        pickup: f.get("pickup") === "on",
                        hours,
                      },
                      String(f.get("reason")),
                    );
                  }}
                >
                  <h2>{t("Venue profile", "ملف القاعة")}</h2>
                  <BrandingFields
                    onBusy={setBusy}
                    venue={venueId}
                    logo={data.profile.logo_asset_id || null}
                    accent={data.profile.accent_color || "#97452d"}
                    ar={ar}
                  />
                  {[
                    [
                      "name",
                      t("English name", "الاسم بالإنجليزية"),
                      data.venue.name,
                    ],
                    [
                      "name_ar",
                      t("Arabic name", "الاسم بالعربية"),
                      data.profile.name_ar,
                    ],
                    [
                      "address",
                      t("English address", "العنوان بالإنجليزية"),
                      data.profile.address,
                    ],
                    [
                      "address_ar",
                      t("Arabic address", "العنوان بالعربية"),
                      data.profile.address_ar,
                    ],
                    [
                      "support_email",
                      t("Support email", "بريد الدعم"),
                      data.profile.support_email,
                    ],
                    [
                      "trn",
                      t(
                        "Tax registration number (15 digits)",
                        "رقم التسجيل الضريبي (١٥ رقماً)",
                      ),
                      data.profile.tax_registration_number,
                    ],
                  ].map(([name, label, value]) => (
                    <Field key={name} label={label}>
                      <input
                        name={name}
                        defaultValue={value}
                        required={name === "name" || name === "name_ar"}
                        maxLength={name === "trn" ? 15 : 300}
                        type={name === "support_email" ? "email" : "text"}
                      />
                    </Field>
                  ))}
                  <p>
                    {t(
                      "Currency: AED · Timezone: Asia/Dubai",
                      "العملة: درهم إماراتي · المنطقة الزمنية: دبي",
                    )}
                  </p>
                  <h2>{t("Vendor tax policy", "السياسة الضريبية للمطاعم")}</h2>
                  <p>
                    {t(
                      "Update existing menu items before tightening these rules. Tax treatment must follow the venue’s agreed invoicing model.",
                      "حدّث المنتجات الحالية قبل تقييد هذه القواعد. يجب أن تتبع المعالجة الضريبية نموذج الفوترة المعتمد للقاعة.",
                    )}
                  </p>
                  <label className="ops-checkbox">
                    <input
                      type="checkbox"
                      name="allow_zero"
                      defaultChecked={(
                        data.profile.allowed_vat_bps || [0, 500]
                      ).includes(0)}
                    />
                    {t("Allow 0% VAT", "السماح بضريبة ٠٪")}
                  </label>
                  <label className="ops-checkbox">
                    <input
                      type="checkbox"
                      name="allow_standard"
                      defaultChecked={(
                        data.profile.allowed_vat_bps || [0, 500]
                      ).includes(500)}
                    />
                    {t("Allow 5% VAT", "السماح بضريبة ٥٪")}
                  </label>
                  <Field label={t("Vendor price entry", "إدخال أسعار المطاعم")}>
                    <select
                      name="price_tax_mode"
                      defaultValue={data.profile.price_tax_mode || "either"}
                    >
                      <option value="either">
                        {t("Included or excluded", "شاملة أو غير شاملة")}
                      </option>
                      <option value="included">
                        {t("VAT included only", "شاملة الضريبة فقط")}
                      </option>
                      <option value="excluded">
                        {t("VAT excluded only", "غير شاملة الضريبة فقط")}
                      </option>
                    </select>
                  </Field>
                  <h2>{t("Service", "الخدمة")}</h2>
                  {[
                    ["ordering_open", t("Accept orders", "استقبال الطلبات")],
                    ["table_delivery", t("Table delivery", "التوصيل للطاولة")],
                    ["pickup", t("Counter pickup", "الاستلام من المطعم")],
                  ].map(([name, label]) => (
                    <label className="ops-checkbox" key={name}>
                      <input
                        type="checkbox"
                        name={name}
                        defaultChecked={Boolean(
                          data.profile[name as keyof Profile],
                        )}
                      />
                      {label}
                    </label>
                  ))}
                  <Field label={t("Closure message", "رسالة الإغلاق")}>
                    <input
                      name="closure_message"
                      defaultValue={data.profile.closure_message}
                      maxLength={300}
                    />
                  </Field>
                  <h2>
                    {t(
                      "Weekly hours (Dubai time)",
                      "ساعات العمل الأسبوعية (توقيت دبي)",
                    )}
                  </h2>
                  <p>
                    {t(
                      "Leave both times blank for a closed day. Split overnight hours between days.",
                      "اترك الوقتين فارغين ليوم مغلق. قسّم ساعات العمل الليلية بين يومين.",
                    )}
                  </p>
                  {[
                    "Sunday",
                    "Monday",
                    "Tuesday",
                    "Wednesday",
                    "Thursday",
                    "Friday",
                    "Saturday",
                  ].map((day, i) => (
                    <fieldset className="hours-row" key={day}>
                      <legend>
                        {ar
                          ? [
                              "الأحد",
                              "الاثنين",
                              "الثلاثاء",
                              "الأربعاء",
                              "الخميس",
                              "الجمعة",
                              "السبت",
                            ][i]
                          : day}
                      </legend>
                      <Field label={t("Opens", "يفتح")}>
                        <input
                          type="time"
                          name={`open-${i}`}
                          defaultValue={
                            data.profile.hours[String(i)]?.[0]?.open ??
                            (Object.keys(data.profile.hours).length
                              ? ""
                              : "00:00")
                          }
                        />
                      </Field>
                      <Field label={t("Closes", "يغلق")}>
                        <input
                          type="time"
                          name={`close-${i}`}
                          defaultValue={
                            data.profile.hours[String(i)]?.[0]?.close ??
                            (Object.keys(data.profile.hours).length
                              ? ""
                              : "00:00")
                          }
                        />
                      </Field>
                    </fieldset>
                  ))}
                  <Field label={t("Reason for changes", "سبب التغييرات")}>
                    <input
                      required
                      name="reason"
                      minLength={3}
                      maxLength={500}
                    />
                  </Field>
                  <Button type="submit" disabled={busy}>
                    {t("Save venue settings", "حفظ إعدادات القاعة")}
                  </Button>
                </form>
              </Card>
            )}
          </>
        )
      )}
      <Dialog
        open={!!edit}
        onClose={() => setEdit(null)}
        title={t(
          edit?.type === "table" ? "Table details" : "Seating zone",
          edit?.type === "table" ? "تفاصيل الطاولة" : "منطقة الجلوس",
        )}
        closeLabel={t("Close", "إغلاق")}
      >
        {edit && (
          <form className="ops-form" onSubmit={submitEdit}>
            <Field label={t("English label", "الاسم بالإنجليزية")}>
              <input
                name="name"
                required
                maxLength={100}
                defaultValue={
                  edit.row
                    ? "label" in edit.row
                      ? edit.row.label
                      : edit.row.name
                    : ""
                }
              />
            </Field>
            <Field label={t("Arabic label", "الاسم بالعربية")}>
              <input
                name="name_ar"
                required
                maxLength={100}
                defaultValue={
                  edit.row
                    ? "label_ar" in edit.row
                      ? edit.row.label_ar
                      : edit.row.name_ar
                    : ""
                }
              />
            </Field>
            {edit.type === "table" && (
              <Field label={t("Seating zone", "منطقة الجلوس")}>
                <select name="zone" defaultValue={(edit.row as Table)?.zone_id}>
                  {data?.zones
                    .filter((z) => z.active)
                    .map((z) => (
                      <option key={z.id} value={z.id}>
                        {ar ? z.name_ar : z.name}
                      </option>
                    ))}
                </select>
              </Field>
            )}
            <label className="ops-checkbox">
              <input
                name="active"
                type="checkbox"
                defaultChecked={edit.row?.active ?? true}
              />
              {t("Active", "نشطة")}
            </label>
            <Field label={t("Reason", "السبب")}>
              <input name="reason" required minLength={3} maxLength={500} />
            </Field>
            <Button type="submit" disabled={busy}>
              {t("Save", "حفظ")}
            </Button>
          </form>
        )}
      </Dialog>
      <Dialog
        open={!!qrAction}
        onClose={() => setQrAction(null)}
        title={t(
          qrAction?.type === "qr.revoke"
            ? "Revoke this QR code?"
            : "Create a new QR code?",
          qrAction?.type === "qr.revoke"
            ? "إلغاء هذا الرمز؟"
            : "إنشاء رمز جديد؟",
        )}
        closeLabel={t("Close", "إغلاق")}
      >
        {qrAction && (
          <form
            className="ops-form"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget),
                expiry = f.get("expiry");
              void save(
                {
                  type: qrAction.type,
                  table_id: qrAction.table.id,
                  version: qrAction.table.version,
                  ...(qrAction.type === "qr.rotate"
                    ? {
                        expires_at: expiry
                          ? new Date(`${expiry}:00+04:00`).toISOString()
                          : null,
                      }
                    : {}),
                },
                String(f.get("reason")),
              );
            }}
          >
            <p>
              {t(
                "Existing printed codes for this table will stop working immediately. Replace the card on the table after generating a new code.",
                "ستتوقف الرموز المطبوعة لهذه الطاولة فوراً. استبدل البطاقة على الطاولة بعد إنشاء الرمز الجديد.",
              )}
            </p>
            {qrAction.type === "qr.rotate" && (
              <Field
                label={t(
                  "Optional expiry (Dubai time)",
                  "انتهاء اختياري (توقيت دبي)",
                )}
              >
                <input name="expiry" type="datetime-local" />
              </Field>
            )}
            <Field label={t("Reason", "السبب")}>
              <input name="reason" required minLength={3} maxLength={500} />
            </Field>
            <Button
              type="submit"
              variant={qrAction.type === "qr.revoke" ? "danger" : "primary"}
              disabled={busy}
            >
              {t("Confirm", "تأكيد")}
            </Button>
          </form>
        )}
      </Dialog>
    </main>
  );
}
