"use client";
import { Pagination, usePage, PaginatedList } from "./pagination";
import { useHallLanguage } from "./use-hall-language";
import RestaurantAppearanceEditor, { type AppearanceProfile } from "../../backend/apps/restaurant-appearance";
import { useEffect, useState, useRef } from "react";
import { Button, Badge, Card, Dialog, Field, Money } from "@hall/ui";
import MenuItemEditor from "./menu-item-editor";
import MenuReviewPanel from "./menu-review-panel";
import MenuImportsPanel, { type MenuImport } from "./menu-imports-panel";
import { type FoodItem, staffCall } from "../lib/menu-types";
type Vendor = { id: string; venue_id: string; name: string };
type Category = {
  id: string;
  version: number;
  name: string;
  name_ar: string;
  active: boolean;
  position: number;
};
type Profile = AppearanceProfile & {
  closed_dates: string[];
  version: number;
  name: string;
  name_ar: string;
  description: string;
  description_ar: string;
  cuisine: string;
  cuisine_ar: string;
  prep_minutes: number;
  closed: boolean;
  paused_until: string | null;
  pause_reason: string;
  temporary_prep_minutes: number | null;
  temporary_prep_until: string | null;
  hours: Record<string, { open: string; close: string }[]>;
  table_delivery: boolean;
  pickup: boolean;
  pickup_instructions: string;
  pickup_instructions_ar: string;
  logo_id: string | null;
};
type Data = {
  pagination: { total: number; limit: number; offset: number };
  imports: MenuImport[];
  tax_policy: { allowed_vat_bps: number[]; price_tax_mode: string };
  subscription_features?: string[];
  profile: Profile;
  categories: Category[];
  items: FoodItem[];
  assets: { id: string; url: string }[];
};
export default function MenuWorkspace() {
  const [importing, setImporting] = useState<MenuImport | null>(null);
  const [ar, setAr] = useHallLanguage(),
    [vendors, setVendors] = useState<Vendor[]>([]),
    [vendorId, setVendorId] = useState(""),
    [data, setData] = useState<Data | null>(null),
    [tab, setTab] = useState("menu"),
    [item, setItem] = useState<FoodItem | null>(null),
    [category, setCategory] = useState<Partial<Category> | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [search, setSearch] = useState(""),
    [logoId, setLogoId] = useState<string | null>(null),
    [confirmSold, setConfirmSold] = useState<FoodItem | null>(null);
  const [closedDates, setClosedDates] = useState<string[]>([]),
    [closedDate, setClosedDate] = useState("");
  const paging = usePage(vendorId + ":" + search);
  const generation = useRef(0);
  const pendingCommand = useRef<{ body: string; key: string } | null>(null);
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const vendor = vendors.find((v) => v.id === vendorId),
    scope = { venue_id: vendor?.venue_id || "", vendor_id: vendorId };
  useEffect(() => {
    void staffCall("access")
      .then((a) => {
        const rows = a.vendors.filter(
          (v: Vendor) =>
            a.platform_verified ||
            a.assignments.some(
              (s: { role: string; venueId: string; vendorId: string }) =>
                (s.role === "venue_admin" && s.venueId === v.venue_id) ||
                (s.role === "vendor_admin" && s.vendorId === v.id),
            ),
        );
        setVendors(rows);
        const requested = new URLSearchParams(window.location.search).get("vendor_id");
        setVendorId(rows.find((row: Vendor) => row.id === requested)?.id || rows[0]?.id || "");
        if (!rows.length) setError("403");
      })
      .catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    document.documentElement.lang = ar ? "ar" : "en";
    document.documentElement.dir = ar ? "rtl" : "ltr";
  }, [ar]);
  const refresh = async () => {
    if (vendor) {
      const gen = ++generation.current;
      const d = await staffCall("menu", { ...scope, q: search, limit: paging.size, offset: paging.offset });
      if (gen !== generation.current) return;
      if (paging.page > 1 && paging.offset >= d.pagination.total) { paging.setPage(Math.max(1, Math.ceil(d.pagination.total / paging.size))); return; }
      setData(d);
      setLogoId(d.profile?.logo_id || null);
      setClosedDates(d.profile?.closed_dates || []);
    }
  };
  useEffect(() => {
    setImporting(null);
    setItem(null);
    if (vendor) void refresh().catch((e) => setError(e.message));
    return () => { generation.current++; };
  }, [vendorId, paging.page, search]);
  useEffect(() => { setData(null); }, [vendorId]);
  const save = async (command: Record<string, unknown>, reason: string) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const body = JSON.stringify({ scope, command, reason });
      if (pendingCommand.current?.body !== body)
        pendingCommand.current = { body, key: crypto.randomUUID() };
      await staffCall("menu-save", {
        ...scope,
        key: pendingCommand.current.key,
        reason,
        command,
      });
      await refresh();
      pendingCommand.current = null;
      setItem(null);
      setImporting(null);
      setCategory(null);
      setConfirmSold(null);
      setNotice(t("Menu updated.", "تم تحديث القائمة."));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const logoUpload = async (file: File) => {
    if (file.size > 3 * 1024 * 1024) {
      setError("IMAGE");
      return;
    }
    setBusy(true);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = "";
      for (let i = 0; i < bytes.length; i += 8192)
        binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
      const r = await staffCall("menu-image", {
        ...scope,
        base64: btoa(binary),
        shape: "square",
        position: "centre",
      });
      setLogoId(r.id);
      setData((old) => (old ? { ...old, assets: [...old.assets, r] } : old));
    } catch {
      setError("IMAGE");
    } finally {
      setBusy(false);
    }
  };
  const fresh: FoodItem = {
    category_id: data?.categories[0]?.id || "",
    name: "",
    name_ar: "",
    description: "",
    description_ar: "",
    price_fils: 0,
    vat_bps: 500,
    price_includes_vat: true,
    image_id: null,
    modifiers: [],
    allergens: [],
    dietary: [],
    available: true,
    active: true,
    position: 0,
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
          Trayza<span> · {t("Kitchen workspace", "مساحة المطعم")}</span>
        </a>
        <Button variant="secondary" onClick={() => setAr(!ar)}>
          {ar ? "English" : "العربية"}
        </Button>
      </header>
      <div className="ops-heading">
        <div>
          <p className="eyebrow">
            {t("YOUR KITCHEN, YOUR MENU", "مطعمك، قائمتك")}
          </p>
          <h1>{t("Ready for a good service.", "جاهزون لخدمة مميزة.")}</h1>
          <p>
            {t(
              "Keep your menu fresh and your guests informed.",
              "حدّث قائمتك وأطلع ضيوفك على الجديد.",
            )}
          </p>
        </div>
        {vendors.length > 0 && (
          <Field label={t("Kitchen", "المطعم")}>
            <select
              value={vendorId}
              onChange={(e) => setVendorId(e.target.value)}
            >
              {vendors.map((v) => (
                <option key={v.id} value={v.id}>
                  {ar && v.id === vendorId && data?.profile
                    ? data.profile.name_ar
                    : v.name}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>
      {error && (
        <div role="alert" className="ui-banner">
          {t(
            error === "401" || error === "403"
              ? "Sign in as a vendor or venue administrator."
              : error === "409"
                ? "The menu changed. Refresh before editing again."
                : "Check all fields and modifier limits, then try again. Images must be JPEG, PNG or WebP under 3 MB.",
            error === "401" || error === "403"
              ? "سجّل الدخول كمدير مطعم أو قاعة."
              : error === "409"
                ? "تغيرت القائمة. حدّثها قبل التعديل مجدداً."
                : "تحقق من جميع الحقول وحدود الخيارات ثم حاول مجدداً. الصور JPEG أو PNG أو WebP وأقل من ٣ ميغابايت.",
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
      {notice && <p role="status">{t("Menu updated.", "تم تحديث القائمة.")}</p>}
      {!data && !error ? (
        <p role="status">{t("Loading your menu…", "جارٍ تحميل قائمتك…")}</p>
      ) : (
        data?.profile && (data.subscription_features && !data.subscription_features.includes("menu") ?
          <div className="ui-banner" role="status"><h2>{t("Activate your restaurant subscription", "فعّل اشتراك مطعمك")}</h2><p>{t("Menu editing needs an active Menu or Service subscription. Your existing menu is saved.", "تعديل القائمة يتطلب اشتراكاً نشطاً في باقة القائمة أو الخدمة. قائمتك الحالية محفوظة.")}</p><a href="/subscribe">{t("View plans & subscribe", "عرض الباقات والاشتراك")}</a> · <a href="/subscriptions">{t("Manage subscription", "إدارة الاشتراك")}</a></div> :
          <>
            <nav
              className="ops-tabs"
              aria-label={t("Menu sections", "أقسام إدارة القائمة")}
            >
              {["menu", "categories", "service", "profile", "imports", "review", "appearance"].map((x, i) => (
                <Button
                  key={x}
                  variant={tab === x ? "primary" : "ghost"}
                  aria-pressed={tab === x}
                  onClick={() => setTab(x)}
                >
                  {
                    [
                      t("Menu items", "المنتجات"),
                      t("Categories", "الفئات"),
                      t("Service & availability", "الخدمة والتوفر"),
                      t("Kitchen profile", "ملف المطعم"),
                      t("Imported references", "المراجع المستوردة"),
                      t("Approval", "الاعتماد"),
                      t("Appearance", "التصميم"),
                    ][i]
                  }
                </Button>
              ))}
            </nav>
            {tab === "appearance" && <RestaurantAppearanceEditor key={`${vendorId}-${data.profile.version}`} profile={data.profile} assets={data.assets} ar={ar}
              onSave={async (appearance, publish, image_rights) => { await staffCall("menu-save", { ...scope, key: crypto.randomUUID(), reason: "Restaurant theme setup", command: { type: "appearance", version: data.profile.version, appearance, publish, image_rights } }); await refresh(); setNotice(t(publish ? "Theme published." : "Theme draft saved.", publish ? "تم نشر التصميم." : "تم حفظ مسودة التصميم.")); }}
              onUpload={(base64, shape) => staffCall("menu-image", { ...scope, base64, shape, position: "centre" })} />}
            {tab === "imports" && <MenuImportsPanel key={vendorId} entries={data.imports || []} ar={ar} busy={busy} canCreate={!!data.categories.length}
              onCreate={(entry, price) => { setImporting(entry); setItem({ ...fresh, name: entry.name, price_fils: price, available: false, description: `${entry.source_branch}. ${entry.source_url}` }); }}
              onDismiss={(entry, reason) => void save({ type: "import_dismiss", id: entry.id, version: entry.version }, reason)} />}
            {tab === "review" && vendor && <MenuReviewPanel key={vendorId} venueId={vendor.venue_id} vendorId={vendorId} ar={ar} />}
            {tab === "menu" && (
              <>
                <div className="ops-toolbar">
                  <Field label={t("Find an item", "البحث عن منتج")}>
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </Field>
                  <Button
                    disabled={!data.categories.length}
                    onClick={() => { setImporting(null); setItem(fresh); }}
                  >
                    {t("Add menu item", "إضافة منتج")}
                  </Button>
                </div>
                {!data.categories.length && (
                  <p>{t("Create a category first.", "أنشئ فئة أولاً.")}</p>
                )}
                <div className="table-grid">
                  {!data.items.length && <p role="status">{t("No matching menu items", "لا توجد أصناف مطابقة")}</p>}
                  {data.items
                    .map((i) => {
                      const image = data.assets.find(
                        (a) => a.id === i.image_id,
                      );
                      return (
                        <Card key={i.id}>
                          <div className="menu-card-image">
                            {image ? (
                              <img src={image.url} alt="" />
                            ) : (
                              <span aria-hidden="true">
                                {(ar ? i.name_ar : i.name).slice(0, 1)}
                              </span>
                            )}
                          </div>
                          <div className="table-card-heading">
                            <h2>{ar ? i.name_ar : i.name}</h2>
                            <Badge
                              tone={
                                i.available && i.active ? "success" : "warning"
                              }
                            >
                              {i.active
                                ? i.available
                                  ? t("Available", "متاح")
                                  : t("Sold out", "نفد")
                                : t("Hidden", "مخفي")}
                            </Badge>
                          </div>
                          <p>{ar ? i.description_ar : i.description}</p>
                          <p>
                            <Money
                              amount={
                                i.price_includes_vat
                                  ? i.price_fils
                                  : i.price_fils +
                                    Math.round(
                                      (i.price_fils * i.vat_bps) / 10000,
                                    )
                              }
                              locale={ar ? "ar" : "en"}
                            />
                            <span className="muted">
                              {" "}
                              · {t("incl. VAT", "شامل الضريبة")}
                            </span>
                          </p>
                          <p className="muted">
                            {t(
                              `${i.modifiers.length} modifier groups`,
                              `${i.modifiers.length} مجموعات خيارات`,
                            )}
                          </p>
                          <div className="ops-actions">
                            <Button
                              variant="secondary"
                              onClick={() => { setImporting(null); setItem(i); }}
                            >
                              {t("Edit item", "تعديل المنتج")}
                            </Button>
                            <Button
                              variant="ghost"
                              onClick={() => setConfirmSold(i)}
                            >
                              {i.available
                                ? t("Mark sold out", "تحديد كنفد")
                                : t("Make available", "إتاحة المنتج")}
                            </Button>
                          </div>
                        </Card>
                      );
                    })}
                </div>
                <Pagination page={paging.page} size={paging.size} total={data.pagination.total} onChange={paging.setPage} ar={ar} disabled={busy} />
              </>
            )}
            {tab === "categories" && (
              <>
                <div className="ops-toolbar">
                  <h2>{t("Menu categories", "فئات القائمة")}</h2>
                  <Button
                    onClick={() =>
                      setCategory({
                        name: "",
                        name_ar: "",
                        position: 0,
                        active: true,
                      })
                    }
                  >
                    {t("Add category", "إضافة فئة")}
                  </Button>
                </div>
                <div className="table-grid">
                  <PaginatedList items={data.categories} ar={ar} resetKey={vendorId} render={(c) => (
                    <Card key={c.id}>
                      <h2>{ar ? c.name_ar : c.name}</h2>
                      <p>
                        {c.active
                          ? t("Visible", "ظاهرة")
                          : t("Hidden", "مخفية")}
                      </p>
                      <Button
                        variant="secondary"
                        onClick={() => setCategory(c)}
                      >
                        {t("Edit category", "تعديل الفئة")}
                      </Button>
                    </Card>
                  )} />
                </div>
              </>
            )}
            {tab === "service" && (
              <Card>
                <form
                  className="ops-form"
                  key={data.profile.version}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget),
                      pause = Number(f.get("pause")),
                      prep = String(f.get("prep"));
                    void save(
                      {
                        type: "service",
                        version: data.profile.version,
                        closed: f.get("closed") === "on",
                        paused_until: pause
                          ? new Date(Date.now() + pause * 60000).toISOString()
                          : null,
                        pause_reason: String(f.get("pause_reason")),
                        temporary_prep_minutes: prep ? Number(prep) : null,
                        temporary_prep_until: prep
                          ? new Date(Date.now() + 60 * 60000).toISOString()
                          : null,
                      },
                      String(f.get("reason")),
                    );
                  }}
                >
                  <h2>{t("Manage the pace", "التحكم بوتيرة العمل")}</h2>
                  <p>
                    {t(
                      `Default preparation time: ${data.profile.prep_minutes} minutes.`,
                      `وقت التحضير الافتراضي: ${data.profile.prep_minutes} دقيقة.`,
                    )}
                  </p>
                  <Badge tone={data.profile.closed ? "warning" : "success"}>
                    {data.profile.closed
                      ? t("Kitchen closed", "المطعم مغلق")
                      : data.profile.paused_until &&
                          new Date(data.profile.paused_until) > new Date()
                        ? t("New orders paused", "استقبال الطلبات متوقف")
                        : t(
                            "Service follows opening hours",
                            "الخدمة حسب ساعات العمل",
                          )}
                  </Badge>
                  <label className="ops-checkbox">
                    <input
                      type="checkbox"
                      name="closed"
                      defaultChecked={data.profile.closed}
                    />
                    {t("Temporarily close this kitchen", "إغلاق المطعم مؤقتاً")}
                  </label>
                  <Field label={t("Pause new orders", "إيقاف الطلبات الجديدة")}>
                    <select name="pause" defaultValue="0">
                      <option value="0">
                        {t(
                          "Accept orders / resume now",
                          "استقبال الطلبات / الاستئناف الآن",
                        )}
                      </option>
                      {[15, 30, 60, 120].map((n) => (
                        <option key={n} value={n}>
                          {t(`${n} minutes`, `${n} دقيقة`)}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={t("Pause reason", "سبب الإيقاف")}>
                    <input
                      name="pause_reason"
                      maxLength={300}
                      defaultValue={data.profile.pause_reason}
                    />
                  </Field>
                  <Field
                    label={t(
                      "Preparation time for the next hour (minutes)",
                      "وقت التحضير للساعة القادمة (دقائق)",
                    )}
                  >
                    <input
                      type="number"
                      name="prep"
                      min={1}
                      max={180}
                      placeholder={t("Use default", "استخدام الافتراضي")}
                    />
                  </Field>
                  <Field label={t("Reason for changes", "سبب التغييرات")}>
                    <input
                      required
                      name="reason"
                      minLength={3}
                      maxLength={500}
                    />
                  </Field>
                  <Button type="submit" disabled={busy}>
                    {t("Update service", "تحديث الخدمة")}
                  </Button>
                </form>
              </Card>
            )}
            {tab === "profile" && (
              <Card>
                <form
                  className="ops-form"
                  key={data.profile.version}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget),
                      hours: Profile["hours"] = {};
                    for (let d = 0; d < 7; d++) {
                      const open = String(f.get(`open-${d}`) || ""),
                        close = String(f.get(`close-${d}`) || "");
                      hours[String(d)] = open && close ? [{ open, close }] : [];
                    }
                    void save(
                      {
                        type: "profile",
                        closed_dates: closedDates,
                        version: data.profile.version,
                        ...Object.fromEntries(
                          [
                            "name",
                            "name_ar",
                            "description",
                            "description_ar",
                            "cuisine",
                            "cuisine_ar",
                            "pickup_instructions",
                            "pickup_instructions_ar",
                          ].map((k) => [k, String(f.get(k))]),
                        ),
                        logo_id: logoId,
                        prep_minutes: Number(f.get("prep_minutes")),
                        hours,
                        table_delivery: f.get("table_delivery") === "on",
                        pickup: f.get("pickup") === "on",
                      },
                      String(f.get("reason")),
                    );
                  }}
                >
                  <h2>{t("Kitchen identity", "هوية المطعم")}</h2>
                  {[
                    ["name", t("English name", "الاسم بالإنجليزية")],
                    ["name_ar", t("Arabic name", "الاسم بالعربية")],
                    [
                      "description",
                      t("English description", "الوصف بالإنجليزية"),
                    ],
                    [
                      "description_ar",
                      t("Arabic description", "الوصف بالعربية"),
                    ],
                    [
                      "cuisine",
                      t("Cuisine (English)", "نوع المأكولات بالإنجليزية"),
                    ],
                    [
                      "cuisine_ar",
                      t("Cuisine (Arabic)", "نوع المأكولات بالعربية"),
                    ],
                    [
                      "pickup_instructions",
                      t(
                        "Pickup instructions (English)",
                        "تعليمات الاستلام بالإنجليزية",
                      ),
                    ],
                    [
                      "pickup_instructions_ar",
                      t(
                        "Pickup instructions (Arabic)",
                        "تعليمات الاستلام بالعربية",
                      ),
                    ],
                  ].map(([name, label]) => (
                    <Field key={name} label={label}>
                      <input
                        name={name}
                        required={name === "name" || name === "name_ar"}
                        maxLength={name.startsWith("description") ? 1500 : 300}
                        defaultValue={String(
                          data.profile[name as keyof Profile] || "",
                        )}
                      />
                    </Field>
                  ))}
                  <Field label={t("Kitchen logo", "شعار المطعم")}>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={busy}
                      onChange={(e) => {
                        if (e.target.files?.[0])
                          void logoUpload(e.target.files[0]);
                      }}
                    />
                  </Field>
                  {logoId && (
                    <img
                      className="kitchen-logo"
                      src={data.assets.find((a) => a.id === logoId)?.url}
                      alt={t("Kitchen logo preview", "معاينة شعار المطعم")}
                    />
                  )}
                  <Button
                    variant="ghost"
                    disabled={!logoId}
                    onClick={() => setLogoId(null)}
                  >
                    {t("Remove logo", "إزالة الشعار")}
                  </Button>
                  <Field
                    label={t(
                      "Default preparation time (minutes)",
                      "وقت التحضير الافتراضي (دقائق)",
                    )}
                  >
                    <input
                      name="prep_minutes"
                      type="number"
                      min={1}
                      max={180}
                      defaultValue={data.profile.prep_minutes}
                    />
                  </Field>
                  <label className="ops-checkbox">
                    <input
                      type="checkbox"
                      name="table_delivery"
                      defaultChecked={data.profile.table_delivery}
                    />
                    {t("Table delivery", "التوصيل للطاولة")}
                  </label>
                  <label className="ops-checkbox">
                    <input
                      type="checkbox"
                      name="pickup"
                      defaultChecked={data.profile.pickup}
                    />
                    {t("Counter pickup", "الاستلام من المطعم")}
                  </label>
                  <fieldset className="modifier-group">
                    <legend>
                      {t("Date-specific closures", "الإغلاق في تواريخ محددة")}
                    </legend>
                    <Field
                      label={t("Closed date (Dubai)", "تاريخ الإغلاق (دبي)")}
                    >
                      <input
                        type="date"
                        value={closedDate}
                        onChange={(e) => setClosedDate(e.target.value)}
                      />
                    </Field>
                    <Button
                      variant="secondary"
                      disabled={
                        !closedDate ||
                        closedDates.includes(closedDate) ||
                        closedDates.length >= 60
                      }
                      onClick={() => {
                        setClosedDates([...closedDates, closedDate].sort());
                        setClosedDate("");
                      }}
                    >
                      {t("Add closed date", "إضافة تاريخ إغلاق")}
                    </Button>
                    {closedDates.map((date) => (
                      <div className="ops-actions" key={date}>
                        <bdi>{date}</bdi>
                        <Button
                          variant="ghost"
                          onClick={() =>
                            setClosedDates(
                              closedDates.filter((d) => d !== date),
                            )
                          }
                        >
                          {t("Remove date", "إزالة التاريخ")}
                        </Button>
                      </div>
                    ))}
                  </fieldset>
                  <h2>
                    {t("Opening hours (Dubai time)", "ساعات العمل (توقيت دبي)")}
                  </h2>
                  <p>
                    {t(
                      "Leave both times blank for a closed day.",
                      "اترك الوقتين فارغين ليوم مغلق.",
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
                  ].map((day, d) => (
                    <fieldset className="hours-row" key={d}>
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
                            ][d]
                          : day}
                      </legend>
                      <Field label={t("Opens", "يفتح")}>
                        <input
                          type="time"
                          name={`open-${d}`}
                          defaultValue={
                            data.profile.hours[String(d)]?.[0]?.open ??
                            (Object.keys(data.profile.hours).length
                              ? ""
                              : "00:00")
                          }
                        />
                      </Field>
                      <Field label={t("Closes", "يغلق")}>
                        <input
                          type="time"
                          name={`close-${d}`}
                          defaultValue={
                            data.profile.hours[String(d)]?.[0]?.close ??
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
                      name="reason"
                      required
                      minLength={3}
                      maxLength={500}
                    />
                  </Field>
                  <Button type="submit" disabled={busy}>
                    {t("Save kitchen profile", "حفظ ملف المطعم")}
                  </Button>
                </form>
              </Card>
            )}
          </>
        )
      )}
      <Dialog
        open={!!item}
        onClose={() => { setItem(null); setImporting(null); }}
        title={t(
          item?.id ? "Edit menu item" : "New menu item",
          item?.id ? "تعديل المنتج" : "منتج جديد",
        )}
        closeLabel={t("Close", "إغلاق")}
      >
        {error && (
          <p role="alert" className="ui-banner">
            {t(
              "Unable to save. Check required fields, modifier limits and the current record version.",
              "تعذر الحفظ. تحقق من الحقول المطلوبة وحدود الخيارات وإصدار السجل الحالي.",
            )}
          </p>
        )}
        {item && (
          <MenuItemEditor
            key={item.id || "new"}
            item={item}
            categories={data?.categories || []}
            ar={ar}
            scope={scope}
            busy={busy}
            taxPolicy={data?.tax_policy}
            onSave={(item, reason) => save({ type: "item", item, ...(!item.id && importing ? { import_id: importing.id, import_version: importing.version } : {}) }, reason)}
          />
        )}
      </Dialog>
      <Dialog
        open={!!category}
        onClose={() => setCategory(null)}
        title={t("Menu category", "فئة القائمة")}
        closeLabel={t("Close", "إغلاق")}
      >
        {error && (
          <p role="alert" className="ui-banner">
            {t(
              "Unable to save. Check the fields and refresh if this category changed.",
              "تعذر الحفظ. تحقق من الحقول وحدّث الفئة إذا تغيرت.",
            )}
          </p>
        )}
        {category && (
          <form
            className="ops-form"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void save(
                {
                  type: "category",
                  ...(category.id
                    ? { id: category.id, version: category.version }
                    : {}),
                  name: f.get("name"),
                  name_ar: f.get("name_ar"),
                  position: Number(f.get("position")),
                  active: f.get("active") === "on",
                },
                String(f.get("reason")),
              );
            }}
          >
            <Field label={t("English name", "الاسم بالإنجليزية")}>
              <input
                required
                name="name"
                maxLength={120}
                defaultValue={category.name}
              />
            </Field>
            <Field label={t("Arabic name", "الاسم بالعربية")}>
              <input
                required
                name="name_ar"
                maxLength={120}
                defaultValue={category.name_ar}
              />
            </Field>
            <Field label={t("Display position", "ترتيب العرض")}>
              <input
                type="number"
                name="position"
                min={0}
                max={10000}
                defaultValue={category.position}
              />
            </Field>
            <label className="ops-checkbox">
              <input
                type="checkbox"
                name="active"
                defaultChecked={category.active}
              />
              {t("Visible", "ظاهرة")}
            </label>
            <Field label={t("Reason", "السبب")}>
              <input required name="reason" minLength={3} maxLength={500} />
            </Field>
            <Button type="submit" disabled={busy}>
              {t("Save category", "حفظ الفئة")}
            </Button>
          </form>
        )}
      </Dialog>
      <Dialog
        open={!!confirmSold}
        onClose={() => setConfirmSold(null)}
        title={t("Change item availability?", "تغيير توفر المنتج؟")}
        closeLabel={t("Close", "إغلاق")}
      >
        {confirmSold && (
          <form
            className="ops-form"
            onSubmit={(e) => {
              e.preventDefault();
              void save(
                {
                  type: "availability",
                  id: confirmSold.id,
                  version: confirmSold.version,
                  available: !confirmSold.available,
                },
                String(new FormData(e.currentTarget).get("reason")),
              );
            }}
          >
            <p>{ar ? confirmSold.name_ar : confirmSold.name}</p>
            <Field label={t("Reason", "السبب")}>
              <input name="reason" required minLength={3} maxLength={500} />
            </Field>
            <Button type="submit" disabled={busy}>
              {t("Confirm", "تأكيد")}
            </Button>
          </form>
        )}
      </Dialog>
    </main>
  );
}
