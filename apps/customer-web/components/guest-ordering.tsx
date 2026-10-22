"use client";
import { PaginatedList } from "./pagination";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ShoppingBag, Clock3, MapPin, SlidersHorizontal } from "lucide-react";
import { Button, Badge, Card, Dialog, Field, Money } from "@hall/ui";
import GuestItem from "./guest-item";
import { customerMenuDescription } from "../lib/customer-menu-copy";
import { themeTokens } from "../../backend/packages/api/src/lib/restaurant-theme";
import GuestBasket from "./guest-basket";
import {
  guestCall,
  guestError,
  GuestError,
  type PublicCatalog,
  type PublicFoodItem,
  type GuestCartView,
  type CartInputLine,
  type FulfillmentMode,
} from "../lib/guest-client";
import { allergenLabels, dietaryLabels } from "../lib/menu-types";
export default function GuestOrdering({ token }: { token: string }) {
  const [ar, setAr] = useState(false),
    [catalog, setCatalog] = useState<PublicCatalog | null>(null),
    [view, setView] = useState<GuestCartView | null>(null),
    [busy, setBusy] = useState(false),
    [fresh, setFresh] = useState(false),
    [online, setOnline] = useState(true),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [reorderSkipped, setReorderSkipped] = useState(0);
  useEffect(() => {
    const n = Number(sessionStorage.getItem("hall-reorder-notice") || 0);
    if (Number.isFinite(n) && n > 0) setReorderSkipped(n);
    sessionStorage.removeItem("hall-reorder-notice");
  }, []);
  const [vendorId, setVendorId] = useState(""),
    [categoryPanel, setCategoryPanel] = useState(false),
    [categoryId, setCategoryId] = useState(""),
    [query, setQuery] = useState(""),
    [cuisine, setCuisine] = useState(""),
    [diet, setDiet] = useState<string[]>([]),
    [exclude, setExclude] = useState<string[]>([]),
    [filters, setFilters] = useState(false),
    [basket, setBasket] = useState(false),
    [replacementLine, setReplacementLine] = useState<CartInputLine | null>(null),
    [activeItem, setActiveItem] = useState<{
      item: PublicFoodItem;
      line?: CartInputLine;
      initialQuantity?: number;
    } | null>(null);
  const boot = useRef<{
      token: string;
      promise: Promise<[PublicCatalog, GuestCartView]>;
    } | null>(null),
    pending = useRef<{ body: string; key: string } | null>(null);
  const openedSelection = useRef(false);
  useEffect(() => {
  }, [vendorId, categoryId, query, cuisine, diet, exclude]);
  useEffect(() => {
    if (!catalog || !view || openedSelection.current) return;
    openedSelection.current = true;
    const query = new URLSearchParams(window.location.search);
    const item = catalog.items.find((i) => i.id === query.get("item"));
    if (item) {
      const amount = Number(query.get("quantity") || 1);
      setActiveItem({
        item,
        initialQuantity:
          Number.isInteger(amount) && amount > 0 && amount <= 20 ? amount : 1,
      });
    } else if (query.get("basket") === "1") setBasket(true);
  }, [catalog, view]);
  const t = (en: string, arabic: string) => (ar ? arabic : en),
    cacheKey = `hall-visit:${token}`;
  const cache = (c: PublicCatalog, v: GuestCartView) => {
    try {
      localStorage.setItem(
        cacheKey,
        JSON.stringify({
          version: 2,
          expires: Math.min(
            Date.now() + 86400000,
            Date.parse(v.cart.expires_at),
          ),
          catalog: c,
          view: {
            ...v,
            cart: { ...v.cart, contact: { name: "", phone: "", email: "" } },
          },
        }),
      );
    } catch {}
  };
  const load = async (): Promise<[PublicCatalog, GuestCartView]> => {
    const action = async () => {
      const results = await Promise.allSettled([
        guestCall<PublicCatalog>("menu", { token }),
        guestCall<GuestCartView>("cart", { action: "read", token }),
      ]);
      for (const r of results) if (r.status === "rejected") throw r.reason;
      return [
        (results[0] as PromiseFulfilledResult<PublicCatalog>).value,
        (results[1] as PromiseFulfilledResult<GuestCartView>).value,
      ] as [PublicCatalog, GuestCartView];
    };
    return navigator.locks
      ? navigator.locks.request(
          "hall-guest-bootstrap",
          { signal: AbortSignal.timeout(30000) },
          action,
        )
      : action();
  };
  const apply = ([c, v]: [PublicCatalog, GuestCartView]) => {
    setCatalog(c);
    if (c.vendors.length === 1) setVendorId(c.vendors[0].id);
    setView(v);
    setFresh(true);
    setError("");
    cache(c, v);
  };
  const invalidate = () => {
    setCatalog(null);
    setView(null);
    setBasket(false);
    setActiveItem(null);
    try {
      localStorage.removeItem(cacheKey);
    } catch {}
  };
  const refresh = async () => {
    setBusy(true);
    try {
      apply(await load());
    } catch (e) {
      if (e instanceof GuestError && e.status < 500) invalidate();
      setError(e instanceof GuestError ? e.code : "TEMPORARILY_UNAVAILABLE");
      setFresh(false);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    let active = true;
    if (!boot.current || boot.current.token !== token) {
      setCatalog(null);
      setView(null);
      setFresh(false);
      setError("");
      try {
        setAr(
          (
            localStorage.getItem("hall-language") || navigator.language
          ).startsWith("ar"),
        );
      } catch {
        setAr(navigator.language.startsWith("ar"));
      }
      if (!boot.current || boot.current.token !== token)
        boot.current = { token, promise: load() };
    }
    boot.current.promise
      .then((result) => {
        if (active) apply(result);
      })
      .catch((e) => {
        if (!active) return;
        setError(e instanceof GuestError ? e.code : "TEMPORARILY_UNAVAILABLE");
        setFresh(false);
        if (e instanceof GuestError && e.status < 500) {
          invalidate();
          return;
        }
        try {
          const cached = JSON.parse(localStorage.getItem(cacheKey) || "null");
          if (
            cached?.version === 2 &&
            Date.now() < cached.expires &&
            Array.isArray(cached.catalog?.vendors) &&
            Array.isArray(cached.catalog?.items) &&
            Array.isArray(cached.view?.cart?.quote?.lines)
          ) {
            setCatalog(cached.catalog);
            setView(cached.view);
          }
        } catch {}
      });
    setOnline(navigator.onLine);
    const offline = () => setOnline(false),
      connected = () => {
        setOnline(true);
        void refresh();
      };
    window.addEventListener("offline", offline);
    window.addEventListener("online", connected);
    return () => {
      active = false;
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", connected);
    };
  }, [token]);
  useEffect(() => {
    document.documentElement.lang = ar ? "ar" : "en";
    document.documentElement.dir = ar ? "rtl" : "ltr";
    try {
      localStorage.setItem("hall-language", ar ? "ar" : "en");
    } catch {}
  }, [ar]);
  useEffect(() => {
    if (!catalog || !fresh) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible" && navigator.onLine)
        void guestCall<PublicCatalog>("menu", { token })
          .then(setCatalog)
          .catch((e) => {
            if (e instanceof GuestError && e.status < 500) {
              invalidate();
              setFresh(false);
              setError(e.code);
            }
          });
    }, 20000);
    return () => clearInterval(timer);
  }, [!!catalog, fresh, token]);
  const mutate = async (
    data: Record<string, unknown>,
  ): Promise<GuestCartView> => {
    const body = JSON.stringify(data);
    if (pending.current?.body !== body)
      pending.current = { body, key: crypto.randomUUID() };
    const next = await guestCall<GuestCartView>("cart", {
      ...data,
      key: pending.current.key,
    });
    pending.current = null;
    setView(next);
    if (catalog) cache(catalog, next);
    return next;
  };
  const change = async (items: CartInputLine[], mode: FulfillmentMode) => {
    if (!view || !fresh || !online) {
      setError("TEMPORARILY_UNAVAILABLE");
      throw new GuestError("TEMPORARILY_UNAVAILABLE", 503);
    }
    setBusy(true);
    setError("");
    try {
      await mutate({
        action: "replace",
        token,
        cart_id: view.cart.id,
        version: view.cart.version,
        items,
        fulfillment: mode,
      });
    } catch (e) {
      setError(e instanceof GuestError ? e.code : "TEMPORARILY_UNAVAILABLE");
      if (e instanceof GuestError && e.status === 409) {
        try {
          const current = await guestCall<GuestCartView>("cart", {
            action: "read",
            token,
          });
          setView(current);
        } catch {}
      }
      throw e;
    } finally {
      setBusy(false);
    }
  };
  const add = async (line: CartInputLine, replaceBasket = false) => {
    if (!view || !catalog) return;
    const incomingVendor = catalog.items.find((item) => item.id === line.item_id)?.vendor_id;
    if (!replaceBasket && view.cart.quote.lines.some((item) => item.vendor_id && item.vendor_id !== incomingVendor)) {
      setReplacementLine(line);
      return;
    }
    const items = [
        ...(replaceBasket ? [] : view.cart.items.filter((i) => i.line_id !== line.line_id)),
        line,
      ],
      vendors = [
        ...new Set(
          items.map(
            (i) => catalog.items.find((x) => x.id === i.item_id)?.vendor_id,
          ),
        ),
      ].map((id) => catalog.vendors.find((v) => v.id === id));
    let mode = view.cart.fulfillment;
    if (!vendors.every((v) => v?.[mode])) {
      if (vendors.every((v) => v?.table_delivery)) mode = "table_delivery";
      else if (vendors.every((v) => v?.pickup)) mode = "pickup";
    }
    try {
      await change(items, mode);
      setReplacementLine(null);
      setNotice("added");
      if (activeItem?.line) setBasket(true);
      setActiveItem(null);
    } catch {}
  };
  const prepare = async (
    contact: { name: string; phone: string; email: string },
    accepted: boolean,
  ) => {
    if (!view || !fresh || !online) {
      setError("TEMPORARILY_UNAVAILABLE");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const prepared = await mutate({
        action: "prepare",
        token,
        cart_id: view.cart.id,
        version: view.cart.version,
        quote_hash: view.cart.quote.quote_hash,
        contact,
        locale: ar ? "ar" : "en",
        accept_terms: accepted,
      });
      const payment = await guestCall<any>("checkout", {
        token,
        cart_id: prepared.cart.id,
        version: prepared.cart.version,
        quote_hash: prepared.cart.quote.quote_hash,
        key: crypto.randomUUID(),
      });
      try {
        sessionStorage.setItem(
          `hall-payment-return:${payment.id}`,
          `/q/${token}`,
        );
      } catch {}
      if (payment.provider === "cashier" && payment.order_id) {
        try {
          const access = await guestCall<any>("order-access", { master_id: payment.order_id });
          location.assign(`/track/${access.order_id}#token=${access.issued_tracking}`);
        } catch { location.assign(`/payment/${payment.id}`); }
      } else location.assign(`/payment/${payment.id}`);
    } catch (e) {
      setError(e instanceof GuestError ? e.code : "TEMPORARILY_UNAVAILABLE");
      if (e instanceof GuestError && e.status === 409) {
        try {
          setView(
            await guestCall<GuestCartView>("cart", { action: "read", token }),
          );
        } catch {}
      }
    } finally {
      setBusy(false);
    }
  };
  const selectedVendor = catalog?.vendors.find((v) => v.id === vendorId) || (catalog?.vendors.length === 1 ? catalog.vendors[0] : undefined),
    count = view?.cart.items.reduce((n, i) => n + i.quantity, 0) || 0;
  const scrollToDishes = () => {
    setCategoryPanel(false);
    requestAnimationFrame(() => document.getElementById("order-dishes")?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start",
    }));
  };
  const found = (catalog?.items || []).filter((i) => {
    const v = catalog?.vendors.find((v) => v.id === i.vendor_id),
      search = [
        i.name,
        i.name_ar,
        i.description,
        i.description_ar,
        v?.name,
        v?.name_ar,
      ]
        .join(" ")
        .toLowerCase();
    return (
      (!vendorId || i.vendor_id === vendorId) &&
      (!categoryId || i.category_id === categoryId) &&
      (!cuisine || v?.cuisine === cuisine) &&
      search.includes(query.toLowerCase()) &&
      diet.every((d) => i.dietary.includes(d)) &&
      !exclude.some((a) => i.allergens.includes(a))
    );
  });
  const activeVendor =
    activeItem &&
    catalog?.vendors.find((v) => v.id === activeItem.item.vendor_id);
  return (
    <main
      id="main"
      tabIndex={-1}
      className="guest-ordering"
      data-single-restaurant={catalog?.vendors.length === 1}
      data-theme={selectedVendor?.theme || "fresh"}
      style={
        {
          ...themeTokens(selectedVendor?.theme, selectedVendor?.accent_color || catalog?.venue.accent_color),
          "--accent-hover": "color-mix(in srgb, var(--accent) 80%, black)",
          "--accent-soft": "color-mix(in srgb, var(--accent) 10%, white)",
        } as CSSProperties
      }
      dir={ar ? "rtl" : "ltr"}
      lang={ar ? "ar" : "en"}
    >
      <header className="guest-header">
        <a className="wordmark" href={`/q/${token}`}>
          {catalog?.venue.logo ? (
            <img
              className="venue-logo"
              src={catalog.venue.logo}
              alt={ar ? catalog.venue.name_ar : catalog.venue.name}
            />
          ) : catalog ? (
            ar ? (
              catalog.venue.name_ar
            ) : (
              catalog.venue.name
            )
          ) : (
            "Trayza"
          )}
          <span>
            {t("Every kitchen. One table.", "كل المطاعم. طاولة واحدة.")}
          </span>
        </a>
        <div className="ops-actions">
          <Button variant="ghost" onClick={() => setAr(!ar)}>
            {ar ? "English" : "العربية"}
          </Button>
          <Button
            variant="secondary"
            aria-label={t(
              `Open basket, ${count} items`,
              `فتح السلة، ${count} منتجات`,
            )}
            onClick={() => {
              setBasket(true);
              setError("");
            }}
          >
            <ShoppingBag size={19} aria-hidden="true" />
            <span>{count}</span>
          </Button>
        </div>
      </header>
      <div className="guest-content">
        {view && (
          <div className="guest-table-tag">
            <MapPin size={16} aria-hidden="true" />
            <span>{ar ? view.table.label_ar : view.table.label}</span>
            <Badge tone="success">
              {t("Table confirmed", "تم تأكيد الطاولة")}
            </Badge>
          </div>
        )}
        {catalog && (!online || !fresh) ? (
          <div className="ui-banner" role="status">
            {t(
              "You’re viewing your saved menu and basket. Reconnect to make changes or check out.",
              "تعرض القائمة والسلة المحفوظتين. أعد الاتصال لإجراء تغييرات أو إتمام الطلب.",
            )}
            <Button variant="ghost" onClick={() => void refresh()}>
              {t("Reconnect", "إعادة الاتصال")}
            </Button>
          </div>
        ) : null}
        {error && !activeItem && !basket && (
          <div role="alert" className="ui-banner">
            {guestError(error, ar)}
            <Button variant="ghost" onClick={() => void refresh()}>
              {t("Try again", "حاول مجدداً")}
            </Button>
          </div>
        )}
        {reorderSkipped > 0 && (
          <p role="status" className="guest-notice">
            {t(
              `${reorderSkipped} unavailable items were skipped. Review current prices and modifiers before checkout.`,
              `تم تخطي ${reorderSkipped} من الأصناف غير المتوفرة. راجع الأسعار والإضافات الحالية قبل الدفع.`,
            )}
          </p>
        )}
        {notice && (
          <p role="status" className="guest-notice">
            {t("Your basket is saved.", "تم حفظ سلتك.")}
          </p>
        )}
        {!catalog && !error ? (
          <div className="guest-loading" role="status">
            <h1>{t("Finding your table…", "جارٍ تحديد طاولتك…")}</h1>
            <p>
              {t(
                "A little something from every kitchen.",
                "شيء مميز من كل مطعم.",
              )}
            </p>
          </div>
        ) : !catalog ? (
          <Card>
            <h1>
              {t(
                error === "QR_UNAVAILABLE"
                  ? "This QR code is unavailable"
                  : "We couldn’t connect",
                error === "QR_UNAVAILABLE"
                  ? "رمز الطاولة غير متاح"
                  : "تعذر الاتصال",
              )}
            </h1>
            <p>{guestError(error, ar)}</p>
            <Button onClick={() => void refresh()}>
              {t("Try again", "حاول مجدداً")}
            </Button>
          </Card>
        ) : (
          <>
            <section className="guest-hero">
              <div>
                <p className="eyebrow">
                  {t(catalog.vendors.length === 1 ? "FRESHLY MADE, JUST FOR YOU" : "WELCOME TO YOUR FOOD HALL", "أهلاً وسهلاً بك")}
                </p>
                <h1>
                  {t(
                    selectedVendor?.name || "What are you craving?",
                    selectedVendor?.name_ar || "ماذا تشتهي اليوم؟",
                  )}
                </h1>
                <p>
                  {t(
                    "Choose your food, add it to your basket, then pick up or order to your table.",
                    "اختر أطباقك وأضفها للسلة، ثم استلمها أو اطلب توصيلها إلى طاولتك.",
                  )}
                </p>
                {selectedVendor?.payment_method === "cashier" && <p className="cashier-notice">{t("Order here · Pay at the cashier", "اطلب هنا · ادفع عند الكاشير")}</p>}
                <span className="guest-venue-name">
                  {ar ? catalog.venue.name_ar : catalog.venue.name}
                </span>
                <a className="guest-start-order" href="#order-menu">{t("Start ordering", "ابدأ طلبك")} <span aria-hidden="true">↓</span></a>
              </div>
              <img
                src={selectedVendor?.cover || "/images/shared-table.png"}
                alt={t(
                  "A shared table of food from different kitchens",
                  "طاولة مشتركة بأطباق من مطاعم مختلفة",
                )}
              />
            </section>
            {!catalog.ordering_open && (
              <p className="ui-banner">
                {t(
                  "Ordering is currently paused. You can still browse the menus.",
                  "الطلب متوقف حالياً. يمكنك تصفح القوائم.",
                )}
              </p>
            )}
            {catalog.vendors.length > 1 && <section aria-labelledby="kitchens-title">
              <div className="guest-section-heading">
                <h2 id="kitchens-title">
                  {t("Choose a restaurant", "اختر مطعمك")}
                </h2>
              </div>
              <div className="guest-vendors guest-vendors-expanded">
                <PaginatedList items={catalog.vendors} ar={ar} render={(v, i) => (
                  <button
                    className={`guest-vendor ${vendorId === v.id ? "selected" : ""}`}
                    key={v.id}
                    aria-pressed={vendorId === v.id}
                    onClick={() => {
                      setVendorId(vendorId === v.id ? "" : v.id);
                      setCategoryId("");
                      document.getElementById("order-menu")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
                    }}
                  >
                    <span className={`vendor-avatar avatar-${i % 4}`}>
                      {v.logo ? (
                        <img src={v.logo} alt="" />
                      ) : (
                        (ar ? v.name_ar : v.name).slice(0, 1)
                      )}
                    </span>
                    <strong>{ar ? v.name_ar : v.name}</strong>
                    <span>{ar ? v.cuisine_ar : v.cuisine}</span>
                    <span className="vendor-service">
                      <Clock3 size={13} aria-hidden="true" />
                      {v.prep_minutes} {t("min", "دقيقة")} ·{" "}
                      {v.status === "open"
                        ? t("Open", "مفتوح")
                        : v.status === "busy"
                          ? t("Busy", "مشغول")
                          : t("Closed", "مغلق")}
                    </span>
                  </button>
                )} />
              </div>
            </section>}
            <section id="order-menu" aria-labelledby="menu-title">
              <div className="guest-section-heading">
                <h2 id="menu-title">
                  {selectedVendor
                    ? ar
                      ? selectedVendor.name_ar
                      : selectedVendor.name
                    : t("Explore the menu", "تصفح القائمة")}
                </h2>
                {vendorId && catalog.vendors.length > 1 && (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setVendorId("");
                      setCategoryId("");
                    }}
                  >
                    {t("All kitchens", "كل المطاعم")}
                  </Button>
                )}
              </div>
              <div className="guest-search-row guest-order-search">
                <Field label={t("Search the menu", "ابحث في القائمة")}>
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t(
                      "Search dishes or drinks…",
                      "أطباق، مطاعم، شيء لذيذ…",
                    )}
                  />
                </Field>
                <Button variant="secondary" onClick={() => setFilters(true)}>
                  <SlidersHorizontal size={18} aria-hidden="true" />
                  {t("Filters", "التصفية")}
                  {diet.length + exclude.length + (cuisine ? 1 : 0) > 0 && (
                    <span>
                      ({diet.length + exclude.length + (cuisine ? 1 : 0)})
                    </span>
                  )}
                </Button>
              </div>
              {catalog.vendors.length === 1 && <nav className="guest-category-rail" aria-label={t("Browse categories", "تصفح الفئات")}>
                <button aria-pressed={!categoryId} onClick={() => {setCategoryId(""); scrollToDishes();}}>{t("All dishes", "كل الأطباق")}</button>
                {catalog.categories.map(c => <button key={c.id} aria-pressed={categoryId === c.id} onClick={() => {setCategoryId(c.id); scrollToDishes();}}>{ar ? c.name_ar : c.name}</button>)}
              </nav>}
              <div className="guest-mobile-category-toggle">
                <Button variant="secondary" aria-expanded={categoryPanel} aria-controls="order-category-panel" onClick={() => setCategoryPanel(!categoryPanel)}>
                  <SlidersHorizontal size={18} aria-hidden="true" /> {t("Categories & filters", "الفئات والتصفية")}
                </Button>
              </div>
              <div className="guest-menu-layout">
              <nav
                id="order-category-panel"
                className={`guest-category-sidebar ${categoryPanel ? "is-open" : ""}`}
                aria-label={t("Menu categories", "فئات القائمة")}
              >
                <h3>{t("Your menu", "قائمتك")}</h3>
                <Field label={t("Restaurant", "المطعم")}>
                  <select value={vendorId} onChange={e => { setVendorId(e.target.value); setCategoryId(""); scrollToDishes(); }}>
                    <option value="">{t("All restaurants", "كل المطاعم")}</option>
                    {catalog.vendors.map(v => <option key={v.id} value={v.id}>{ar ? v.name_ar : v.name}</option>)}
                  </select>
                </Field>
                <Button variant="secondary" onClick={() => setFilters(true)}>
                  {t("Dietary & allergy filters", "تصفية الغذاء والحساسية")}
                </Button>
                {!vendorId && <p>{t("Choose a restaurant to browse its categories.", "اختر مطعماً لتصفح فئات قائمته.")}</p>}
                <Button
                  variant={!categoryId ? "primary" : "ghost"}
                  aria-pressed={!categoryId}
                  onClick={() => { setCategoryId(""); scrollToDishes(); }}
                >
                  {t("All dishes", "كل الأطباق")}
                </Button>
                {catalog.categories
                  .filter((c) => !!vendorId && c.vendor_id === vendorId)
                  .map((c) => (
                    <Button
                      key={c.id}
                      variant={categoryId === c.id ? "primary" : "ghost"}
                      aria-pressed={categoryId === c.id}
                      onClick={() => { setCategoryId(c.id); scrollToDishes(); }}
                    >
                      {ar ? c.name_ar : c.name}
                      {!vendorId && (
                        <small>
                          {" "}
                          ·{" "}
                          {ar
                            ? catalog.vendors.find((v) => v.id === c.vendor_id)
                                ?.name_ar
                            : catalog.vendors.find((v) => v.id === c.vendor_id)
                                ?.name}
                        </small>
                      )}
                    </Button>
                  ))}
              </nav>
              <div id="order-dishes" className="guest-menu-results">
              {categoryId && <h3 className="guest-selected-category">{(() => { const category = catalog.categories.find(c => c.id === categoryId); return ar ? category?.name_ar : category?.name; })()}</h3>}
              {!found.length ? (
                <div className="ui-empty">
                  <h3>
                    {t(
                      "Nothing on the menu matches yet.",
                      "لا توجد أطباق مطابقة حالياً.",
                    )}
                  </h3>
                  <p>
                    {t(
                      "Try another search or clear your filters.",
                      "جرّب بحثاً آخر أو امسح عوامل التصفية.",
                    )}
                  </p>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setQuery("");
                      setCuisine("");
                      setDiet([]);
                      setExclude([]);
                      setCategoryId("");
                      setVendorId("");
                    }}
                  >
                    {t("Clear filters", "مسح التصفية")}
                  </Button>
                </div>
              ) : (
                <div className="guest-food-grid">
                  <PaginatedList items={found} ar={ar} resetKey={query + cuisine + categoryId + vendorId + diet.join() + exclude.join()} render={(item) => {
                    const vendor = catalog.vendors.find(
                      (v) => v.id === item.vendor_id,
                    );
                    return (
                      <button
                        className="guest-food-card"
                        key={item.id}
                        onClick={() => {
                          setError("");
                          setActiveItem({ item });
                        }}
                      >
                        <div className="guest-food-image">
                          {item.image ? (
                            <img src={item.image} alt="" />
                          ) : (
                            <span aria-hidden="true">
                              {(ar ? item.name_ar : item.name).slice(0, 1)}
                            </span>
                          )}
                          {!item.available && (
                            <Badge tone="warning">{t("Sold out", "نفد")}</Badge>
                          )}
                        </div>
                        <div className="guest-food-copy">
                          <small>{ar ? vendor?.name_ar : vendor?.name}</small>
                          <h3>{ar ? item.name_ar : item.name}</h3>
                          {customerMenuDescription(ar ? item.description_ar : item.description) && <p>{customerMenuDescription(ar ? item.description_ar : item.description)}</p>}
                          <div className="guest-food-price">
                            <strong>
                              <Money
                                amount={
                                  item.price_includes_vat
                                    ? item.price_fils
                                    : item.price_fils +
                                      Math.round(
                                        (item.price_fils * item.vat_bps) /
                                          10000,
                                      )
                                }
                                locale={ar ? "ar" : "en"}
                              />
                            </strong>
                            <span className="food-add" aria-hidden="true">
                              {t("Add +", "أضف +")}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  }} />
                </div>
              )}

              <p className="guest-pricing-note">
                {t(
                  "Displayed item prices include VAT. Check item details for allergens and available options.",
                  "أسعار المنتجات المعروضة تشمل الضريبة. راجع التفاصيل لمسببات الحساسية والخيارات المتاحة.",
                )}
              </p>
              </div>
              </div>
            </section>
          </>
        )}
        <footer className="guest-footer">
          <span>Trayza</span>
          <a href={ar ? "/policies?lang=ar" : "/policies"}>
            {t("Ordering information & privacy", "معلومات الطلب والخصوصية")}
          </a>
        </footer>
      </div>
      {view && count > 0 && !basket && !activeItem && (
        <div className="guest-basket-bar">
          <Button
            onClick={() => {
              setError("");
              setBasket(true);
            }}
          >
            <span>
              <ShoppingBag size={18} aria-hidden="true" />{" "}
              {t("View basket", "عرض السلة")} · {count}
            </span>
            <Money
              amount={view.cart.quote.total_fils}
              locale={ar ? "ar" : "en"}
            />
          </Button>
        </div>
      )}
      <Dialog
        open={!!activeItem && !replacementLine}
        onClose={() => {
          if (replacementLine) return;
          setActiveItem(null);
          setError("");
        }}
        title={
          activeItem
            ? ar
              ? activeItem.item.name_ar
              : activeItem.item.name
            : ""
        }
        closeLabel={t("Close", "إغلاق")}
      >
        {activeItem && (
          <>
            <p className="guest-item-vendor">
              {ar ? activeVendor?.name_ar : activeVendor?.name} ·{" "}
              {activeVendor?.prep_minutes} {t("min", "دقيقة")}
            </p>
            {!activeVendor?.accepting_orders && (
              <p className="ui-banner">
                {guestError("VENDOR_UNAVAILABLE", ar)}
              </p>
            )}
            <GuestItem
              key={activeItem.line?.line_id || activeItem.item.id}
              item={activeItem.item}
              line={activeItem.line}
              initialQuantity={activeItem.initialQuantity}
              ar={ar}
              busy={
                busy || !fresh || !online || !activeVendor?.accepting_orders
              }
              error={error ? guestError(error, ar) : ""}
              onAdd={add}
            />
          </>
        )}
      </Dialog>
      <Dialog
        open={!!replacementLine}
        onClose={() => { if (!busy) setReplacementLine(null); }}
        title={t("Start a new restaurant order?", "بدء طلب من مطعم آخر؟")}
        closeLabel={t("Close", "إغلاق")}
      >
        <p>{t("Each checkout is for one restaurant. You can keep your current basket, or replace it with this item.", "كل عملية دفع تخص مطعماً واحداً. يمكنك الاحتفاظ بسلتك الحالية أو استبدالها بهذا المنتج.")}</p>
        {error && <p role="alert">{guestError(error, ar)}</p>}
        <Button disabled={busy} onClick={() => setReplacementLine(null)}>{t("Keep my basket", "الاحتفاظ بالسلة")}</Button>
        <Button disabled={busy || !fresh || !online} onClick={() => { if (replacementLine) void add(replacementLine, true); }}>{t("Replace basket", "استبدال السلة")}</Button>
      </Dialog>
      <Dialog
        open={basket}
        onClose={() => {
          setBasket(false);
          setError("");
        }}
        title={t("Your basket", "سلتك")}
        closeLabel={t("Close", "إغلاق")}
      >
        {view && (
          <GuestBasket
            view={view}
            ar={ar}
            busy={busy || !fresh || !online}
            error={error ? guestError(error, ar) : ""}
            onChange={async (items, mode) => {
              try {
                await change(items, mode);
              } catch {}
            }}
            onEdit={(line) => {
              const item = catalog?.items.find((i) => i.id === line.item_id);
              if (item) {
                setBasket(false);
                setError("");
                setActiveItem({ item, line });
              }
            }}
            onPrepare={prepare}
          />
        )}
      </Dialog>
      <Dialog
        open={filters}
        onClose={() => setFilters(false)}
        title={t("Find something you’ll love", "اعثر على ما تحب")}
        closeLabel={t("Close", "إغلاق")}
      >
        <div className="ops-form">
          <Field label={t("Cuisine", "نوع المأكولات")}>
            <select
              value={cuisine}
              onChange={(e) => setCuisine(e.target.value)}
            >
              <option value="">{t("All cuisines", "كل المأكولات")}</option>
              {catalog?.vendors.map((v) => (
                <option key={v.id} value={v.cuisine}>
                  {ar ? v.cuisine_ar : v.cuisine}
                </option>
              ))}
            </select>
          </Field>
          <fieldset className="guest-modifiers">
            <legend>{t("Dietary preferences", "التفضيلات الغذائية")}</legend>
            {Object.entries(dietaryLabels).map(([id, label]) => (
              <label className="ops-checkbox" key={id}>
                <input
                  type="checkbox"
                  checked={diet.includes(id)}
                  onChange={(e) =>
                    setDiet(
                      e.target.checked
                        ? [...diet, id]
                        : diet.filter((x) => x !== id),
                    )
                  }
                />
                {label[ar ? 1 : 0]}
              </label>
            ))}
          </fieldset>
          <fieldset className="guest-modifiers">
            <legend>
              {t("Hide items containing", "إخفاء المنتجات التي تحتوي على")}
            </legend>
            <p>
              {t(
                "Labels are provided by the kitchen. Ask about cross-contact before ordering if you have an allergy.",
                "يقدم المطعم هذه المعلومات. اسأل عن التلامس مع مسببات الحساسية قبل الطلب إذا كانت لديك حساسية.",
              )}
            </p>
            {Object.entries(allergenLabels).map(([id, label]) => (
              <label className="ops-checkbox" key={id}>
                <input
                  type="checkbox"
                  checked={exclude.includes(id)}
                  onChange={(e) =>
                    setExclude(
                      e.target.checked
                        ? [...exclude, id]
                        : exclude.filter((x) => x !== id),
                    )
                  }
                />
                {label[ar ? 1 : 0]}
              </label>
            ))}
          </fieldset>
          <Button onClick={() => { setFilters(false); scrollToDishes(); }}>
            {t("Show dishes", "عرض الأطباق")}
          </Button>
        </div>
      </Dialog>
    </main>
  );
}
