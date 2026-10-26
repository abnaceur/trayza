"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useHallLocale } from "./use-hall-language";
import { detailedFeatures } from "./marketing/plans";
import styles from "./subscribe.module.css";

type Price = {
  id: string;
  interval: "month" | "year";
  amount: number;
  features: string[];
};
type Plan = {
  code: string;
  name: string;
  name_ar: string;
  description: string;
  description_ar: string;
  features: string[];
  prices: Price[];
};
type Account = {
  id: string;
  vendor_id: string;
  mode: string;
  status: string;
  features: string[];
  price: (Price & { plan_code: string }) | null;
  location?: { name: string; name_ar: string };
  period_end: string | null;
  invoices?: { status: string; amount_paid: number; created_at: string }[];
};
type Quote = {
  id: string;
  price_id: string;
  amount: number;
  discount: number;
  total: number;
  offer: {
    code: string;
    duration: string;
    months: number | null;
    first_purchase: boolean;
  } | null;
};
type Catalog = {
  mode: string;
  checkout_ready: boolean;
  plans: Plan[];
  accounts?: Account[];
  locations?: { id: string; name: string; name_ar: string }[];
  admin?: boolean;
};
async function request(operation: string, body: Record<string, unknown> = {}) {
  const r = await fetch(`/api/staff/${operation}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(65000),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.code || String(r.status));
  return data;
}
export default function Subscribe() {
  const [locale, setLocale] = useHallLocale(),
    ar = locale === "ar",
    t = (en: string, a: string) => (ar ? a : en);
  const [catalog, setCatalog] = useState<Catalog | null>(null),
    [billing, setBilling] = useState<Catalog | null>(null);
  const [planCode, setPlanCode] = useState("service"),
    [interval, setInterval] = useState("month"),
    [mode, setMode] = useState("");
  const [selected, setSelected] = useState(""),
    [location, setLocation] = useState(""),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false);
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [owner, setOwner] = useState(""),
    [restaurant, setRestaurant] = useState(""),
    [restaurantAr, setRestaurantAr] = useState("");
  const [consent, setConsent] = useState(false),
    [coupon, setCoupon] = useState(""),
    [error, setError] = useState(""),
    [returned, setReturned] = useState(false),
    [cancelled, setCancelled] = useState(false);
  const [waiting, setWaiting] = useState(false),
    signupKey = useRef<string | null>(null),
    lock = useRef(false),
    poll = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [quoted, setQuoted] = useState<{
    selection: string;
    value: Quote;
  } | null>(null);
  const [quoteError, setQuoteError] = useState("");
  const [quoteRetry, setQuoteRetry] = useState(0);
  const queryRef = useRef({ mode: "", account: "" });
  const activeCatalog = billing || catalog;
  const plan = activeCatalog?.plans.find((p) => p.code === planCode);
  const price = plan?.prices.find((p) => p.interval === interval);
  const account = billing?.accounts?.find((a) => a.id === selected);
  const unlocked = !!account?.features.includes("menu");
  const ready = !!activeCatalog?.checkout_ready;
  const quoteSelection = JSON.stringify({
    mode,
    price: price?.id,
    coupon,
    selected,
    signedIn: !!billing,
  });
  const quote = quoted?.selection === quoteSelection ? quoted.value : null;
  const latestPaid = account?.invoices
    ?.filter((i) => i.status === "paid")
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const planFeatures = price?.features || plan?.features || [];
  const next = `/subscribe?plan=${encodeURIComponent(planCode)}&interval=${interval}${mode ? `&mode=${mode}` : ""}${coupon ? `&promotion=${encodeURIComponent(coupon)}` : ""}${selected ? `&account=${encodeURIComponent(selected)}` : ""}${returned ? "&checkout=returned" : ""}`;
  const signIn = `/staff?next=${encodeURIComponent(next)}&actor=member`;
  async function loadBilling(selectedMode = mode) {
    const data: Catalog = await request(
      "billing",
      selectedMode ? { mode: selectedMode } : {},
    );
    setBilling(data);
    setMode(data.mode);
    setSelected((old) =>
      data.accounts?.some((a) => a.id === old)
        ? old
        : queryRef.current.account
          ? data.accounts?.find((a) => a.id === queryRef.current.account)?.id ||
            ""
          : data.accounts?.[0]?.id || "",
    );
    setLocation((old) =>
      data.locations?.some((v) => v.id === old)
        ? old
        : data.locations?.[0]?.id || "",
    );
    return data;
  }
  useEffect(() => {
    let active = true;
    const q = new URLSearchParams(window.location.search);
    if (q.get("lang") === "ar") setLocale("ar");
    queryRef.current = {
      mode: ["live", "sandbox"].includes(q.get("mode") || "")
        ? q.get("mode")!
        : "",
      account: q.get("account") || "",
    };
    if (q.get("plan")) setPlanCode(q.get("plan")!);
    setInterval(q.get("interval") === "year" ? "year" : "month");
    setReturned(q.get("checkout") === "returned");
    setCancelled(q.get("checkout") === "cancelled");
    setCoupon(q.get("promotion") || "");
    if (["returned", "cancelled"].includes(q.get("checkout") || "")) {
      try {
        sessionStorage.removeItem("trayza_checkout_attempt");
      } catch {}
    }
    (async () => {
      try {
        const r = await fetch("/api/billing-plans", { cache: "no-store" });
        if (!r.ok) throw new Error();
        const data: Catalog = await r.json();
        if (!active) return;
        setCatalog(data);
        setMode(queryRef.current.mode || data.mode);
        try {
          await loadBilling(queryRef.current.mode || data.mode);
        } catch {
          setMode(data.mode);
          /* Signup and sign-in remain available. */
        }
      } catch {
        if (active) setError("CATALOG_UNAVAILABLE");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
      if (poll.current) clearTimeout(poll.current);
    };
  }, []);
  useEffect(() => {
    if (loading || !price || !ready || unlocked) return;
    let active = true;
    setQuoteError("");
    const timer = setTimeout(async () => {
      try {
        const value: Quote = await request(
          billing ? "billing-quote" : "subscription-quote",
          {
            plan_code: planCode,
            interval,
            promotion_code: coupon,
            ...(billing
              ? { mode, ...(selected ? { account_id: selected } : {}) }
              : {}),
          },
        );
        if (!active) return;
        setQuoted({ selection: quoteSelection, value });
        // Keep the selected offer explicit after the server applies it automatically.
        // A later expiry must ask for review instead of silently charging full price.
        if (!coupon && value.offer) setCoupon(value.offer.code);
      } catch (e) {
        if (active) {
          setQuoted(null);
          setQuoteError(
            e instanceof Error ? e.message : "BILLING_QUOTE_UNAVAILABLE",
          );
        }
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [loading, ready, unlocked, quoteSelection, quoteRetry]);
  useEffect(() => {
    if (loading) return;
    const url = new URL(window.location.href);
    url.searchParams.set("plan", planCode);
    url.searchParams.set("interval", interval);
    if (coupon) url.searchParams.set("promotion", coupon);
    else url.searchParams.delete("promotion");
    window.history.replaceState(null, "", url);
  }, [loading, planCode, interval, coupon]);
  async function syncPayment() {
    if (!selected || lock.current) return;
    lock.current = true;
    setWaiting(true);
    setError("");
    try {
      await request("billing-save", {
        key: crypto.randomUUID(),
        mode,
        reason: "Confirm subscription payment",
        command: { action: "sync", account_id: selected },
      });
      await loadBilling();
    } catch {
      setError("PAYMENT_PENDING");
    } finally {
      setWaiting(false);
      lock.current = false;
    }
  }
  useEffect(() => {
    if (!returned || !selected || unlocked) return;
    let stopped = false,
      attempts = 0;
    void syncPayment();
    const tick = async () => {
      try {
        const data = await loadBilling();
        if (
          data.accounts
            ?.find((a) => a.id === selected)
            ?.features.includes("menu")
        )
          return;
      } catch {
        /* Keep the pending state. */
      }
      if (!stopped && ++attempts < 20) poll.current = setTimeout(tick, 3000);
    };
    poll.current = setTimeout(tick, 3000);
    return () => {
      stopped = true;
      if (poll.current) clearTimeout(poll.current);
    };
  }, [returned, selected]);
  async function register(event: FormEvent) {
    event.preventDefault();
    if (lock.current || !price || !ready || !quote) return;
    lock.current = true;
    setBusy(true);
    setError("");
    const storageKey = `trayza_signup:${email.trim().toLowerCase()}`;
    try {
      signupKey.current =
        sessionStorage.getItem(storageKey) || crypto.randomUUID();
      sessionStorage.setItem(storageKey, signupKey.current);
    } catch {
      signupKey.current ||= crypto.randomUUID();
    }
    try {
      const created = await request("subscribe-register", {
        key: signupKey.current,
        email,
        password,
        owner_name: owner,
        restaurant_name: restaurant,
        restaurant_name_ar: restaurantAr,
        plan_code: planCode,
        interval,
        consent,
        promotion_code: quote.offer?.code || "",
        quote_id: quote.id,
      });
      await request("login", { actor: "member", email, password });
      setPassword("");
      queryRef.current.account = created.account_id;
      setSelected(created.account_id);
      setMode(created.mode);
      await loadBilling(created.mode);
    } catch (e) {
      setError(e instanceof Error ? e.message : "SIGNUP_FAILED");
      if (e instanceof Error && e.message.startsWith("BILLING_")) {
        setQuoted(null);
        setQuoteRetry((n) => n + 1);
      }
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function checkout() {
    if (lock.current || !price || !ready || !quote) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      let id = selected;
      if (!id) {
        if (!location) throw new Error("LOCATION_REQUIRED");
        const enrolled = await request("billing-save", {
          key: crypto.randomUUID(),
          mode,
          reason: "Owner starts a restaurant subscription",
          command: { action: "self_enroll", vendor_id: location },
        });
        id = enrolled.account_id;
        setSelected(id);
        queryRef.current.account = id;
        await loadBilling();
      }
      const signature = JSON.stringify({
        id,
        mode,
        price: price.id,
        coupon,
        quote: quote.id,
      });
      let saved: { signature: string; key: string; createdAt: number } | null =
        null;
      try {
        saved = JSON.parse(
          sessionStorage.getItem("trayza_checkout_attempt") || "null",
        );
      } catch {}
      const key =
        saved?.signature === signature &&
        Date.now() - saved.createdAt < 23 * 3600000
          ? saved.key
          : crypto.randomUUID();
      try {
        sessionStorage.setItem(
          "trayza_checkout_attempt",
          JSON.stringify({ signature, key, createdAt: Date.now() }),
        );
      } catch {
        /* Checkout also uses server-side deduplication. */
      }
      const result = await request("billing-save", {
        key,
        mode,
        reason: "Restaurant owner subscription checkout",
        command: {
          action: "checkout",
          account_id: id,
          price_id: price.id,
          promotion_code: coupon,
          quote_id: quote.id,
        },
      });
      const url = new URL(result.url);
      if (
        url.protocol !== "https:" ||
        url.hostname !== "checkout.stripe.com" ||
        url.username ||
        url.password
      )
        throw new Error("BILLING_REDIRECT_INVALID");
      window.location.assign(url.href);
    } catch (e) {
      setError(e instanceof Error ? e.message : "CHECKOUT_FAILED");
      if (
        e instanceof Error &&
        e.message.startsWith("BILLING_") &&
        e.message !== "BILLING_OPERATION_PENDING"
      ) {
        try {
          sessionStorage.removeItem("trayza_checkout_attempt");
        } catch {}
      }
      setQuoted(null);
      setQuoteRetry((n) => n + 1);
      setBusy(false);
      lock.current = false;
    }
  }
  const errors: Record<string, string> = {
    BILLING_QUOTE_CHANGED: t(
      "The price or offer changed. Review the updated total before continuing.",
      "تغير السعر أو العرض. راجع الإجمالي المحدّث قبل المتابعة.",
    ),
    BILLING_COUPON_UNAVAILABLE: t(
      "This offer has expired or is not available for this restaurant and plan. Update the promotion code to continue.",
      "انتهى العرض أو أنه غير متاح لهذا المطعم والباقة. حدّث رمز العرض للمتابعة.",
    ),
    SIGNUP_ACCOUNT_EXISTS: t(
      "An account already exists or this signup changed. Sign in to continue, or retry with the original signup details.",
      "يوجد حساب بالفعل أو تغيرت بيانات التسجيل. سجّل الدخول للمتابعة أو أعد المحاولة بالبيانات الأصلية.",
    ),
    BILLING_CHECKOUT_UNAVAILABLE: t(
      "Online subscriptions are not ready yet. Please contact the Trayza team.",
      "الاشتراكات الإلكترونية غير جاهزة بعد. تواصل مع فريق تريزا.",
    ),
    BILLING_OPERATION_PENDING: t(
      "We are still confirming your request. Retry with the same plan; no second subscription will be created.",
      "جارٍ تأكيد طلبك. أعد المحاولة بالباقة نفسها؛ لن يتم إنشاء اشتراك ثانٍ.",
    ),
    BILLING_PROMOTION_INVALID: t(
      "This promotion is unavailable for the selected plan.",
      "هذا العرض غير متاح للباقة المختارة.",
    ),
    BILLING_SUBSCRIPTION_EXISTS: t(
      "This restaurant already has a subscription. Open Manage subscription to change its plan.",
      "لهذا المطعم اشتراك بالفعل. افتح إدارة الاشتراك لتغيير الباقة.",
    ),
    PAYMENT_PENDING: t(
      "Payment is still being confirmed. You can check again here; features unlock after Stripe confirms payment.",
      "لا يزال الدفع قيد التأكيد. يمكنك التحقق مجدداً؛ تُفعّل المزايا بعد تأكيد Stripe.",
    ),
    LOCATION_REQUIRED: t(
      "Choose a restaurant location first.",
      "اختر فرع المطعم أولاً.",
    ),
  };
  return (
    <main
      className={styles.page}
      lang={ar ? "ar" : "en"}
      dir={ar ? "rtl" : "ltr"}
    >
      <header className={styles.header}>
        <a className={styles.brand} href="/">
          Trayza<span aria-hidden="true">.</span>
        </a>
        <button onClick={() => setLocale(ar ? "en" : "ar")}>
          {ar ? "English" : "العربية"}
        </button>
      </header>
      {mode === "sandbox" && (
        <p className={styles.test}>
          {t(
            "Sandbox checkout — test payments only. No real money is charged.",
            "دفع تجريبي فقط — لا يتم خصم أموال حقيقية.",
          )}
        </p>
      )}
      <div className={styles.intro}>
        <ol className={styles.steps}>
          <li aria-current={!billing ? "step" : undefined}>
            {t("1 · Choose your plan", "١ · اختر باقتك")}
          </li>
          <li aria-current={billing && !unlocked ? "step" : undefined}>
            {t("2 · Restaurant & secure payment", "٢ · المطعم والدفع الآمن")}
          </li>
          <li aria-current={unlocked ? "step" : undefined}>
            {t("3 · Start using Trayza", "٣ · ابدأ استخدام تريزا")}
          </li>
        </ol>
        <h1>
          {unlocked
            ? t(
                "Your restaurant is ready for its next chapter.",
                "مطعمك جاهز لخطوته التالية.",
              )
            : t("One plan. A better service.", "باقة واحدة. خدمة أفضل.")}
        </h1>
        <p>
          {t(
            "Choose the tools your restaurant needs. Pay securely with Stripe, then set up your menu and team.",
            "اختر الأدوات التي يحتاجها مطعمك. ادفع بأمان عبر Stripe ثم جهّز قائمتك وفريقك.",
          )}
        </p>
      </div>
      {loading ? (
        <p role="status">
          {t(
            "Loading your subscription options…",
            "جارٍ تحميل خيارات الاشتراك…",
          )}
        </p>
      ) : (
        <div className={styles.grid}>
          <section className={styles.card}>
            {error && (
              <p className={styles.error} role="alert">
                {errors[error] ||
                  t(
                    "We couldn’t complete that step. Your details are still here. Please retry or sign in if you already have an account.",
                    "تعذر إكمال هذه الخطوة. بياناتك محفوظة هنا. أعد المحاولة أو سجّل الدخول إذا كان لديك حساب.",
                  )}
              </p>
            )}
            {unlocked ? (
              <>
                <span className={styles.success} aria-hidden="true">
                  ✓
                </span>
                <h2>{t("Subscription confirmed", "تم تأكيد الاشتراك")}</h2>
                <p>
                  {t(
                    "Your included features are now available. Start by adding your menu, setting up your tables, and inviting your team.",
                    "مزايا باقتك متاحة الآن. ابدأ بإضافة القائمة وإعداد الطاولات ودعوة فريقك.",
                  )}
                </p>
                <div className={styles.links}>
                  <a className={styles.primary} href="/menu-management">
                    {t("Set up my menu", "إعداد قائمتي")}
                  </a>
                  <a className={styles.secondary} href="/staff">
                    {t("Open my workspace", "فتح مساحة العمل")}
                  </a>
                  <a href={`/subscriptions?account=${selected}&mode=${mode}`}>
                    {t(
                      "Manage subscription & invoices",
                      "إدارة الاشتراك والفواتير",
                    )}
                  </a>
                </div>
                <div className={styles.comparison}>
                  <p>
                    {account?.features.includes("ordering")
                      ? t(
                          "Included: QR ordering, kitchen display and floor service.",
                          "مشمول: طلبات QR وشاشة المطبخ وخدمة الصالة.",
                        )
                      : t(
                          "Ordering and kitchen workflows require the Service plan.",
                          "الطلبات وإدارة المطبخ تتطلب باقة الخدمة.",
                        )}
                  </p>
                  <p>
                    {account?.features.includes("reporting")
                      ? t(
                          "Included: operational reporting.",
                          "مشمول: تقارير التشغيل.",
                        )
                      : t(
                          "Operational reporting requires the Service plan.",
                          "تقارير التشغيل تتطلب باقة الخدمة.",
                        )}
                  </p>
                </div>
              </>
            ) : returned ? (
              <>
                <h2>{t("Confirming your payment", "جارٍ تأكيد الدفع")}</h2>
                <p>
                  {t(
                    "We’re checking the payment with Stripe. Returning to this page alone does not activate your subscription.",
                    "نتحقق من الدفع لدى Stripe. العودة إلى هذه الصفحة وحدها لا تُفعّل الاشتراك.",
                  )}
                </p>
                {billing ? (
                  <button
                    className={styles.primary}
                    disabled={waiting || !selected}
                    onClick={() => void syncPayment()}
                  >
                    {waiting
                      ? t("Checking…", "جارٍ التحقق…")
                      : t("Check payment status", "التحقق من حالة الدفع")}
                  </button>
                ) : (
                  <a className={styles.primary} href={signIn}>
                    {t(
                      "Sign in to view my subscription",
                      "سجّل الدخول لعرض اشتراكك",
                    )}
                  </a>
                )}
              </>
            ) : (
              <>
                <h2>
                  {billing
                    ? t("Review your subscription", "راجع اشتراكك")
                    : t("Create your restaurant account", "أنشئ حساب مطعمك")}
                </h2>
                {cancelled && (
                  <p className={styles.notice}>
                    {t(
                      "Checkout was cancelled. You can review your plan and try again.",
                      "تم إلغاء الدفع. يمكنك مراجعة باقتك والمحاولة مجدداً.",
                    )}
                  </p>
                )}
                {!ready && (
                  <p className={styles.notice}>
                    {t(
                      "Online checkout is temporarily unavailable. You can explore the packages or contact us for help.",
                      "الدفع الإلكتروني غير متاح مؤقتاً. يمكنك استكشاف الباقات أو التواصل معنا للمساعدة.",
                    )}{" "}
                    <a href="/#contact">
                      {t("Contact Trayza", "تواصل مع تريزا")}
                    </a>
                  </p>
                )}
                {!billing ? (
                  <>
                    <p>
                      {t("Already have an account?", "هل لديك حساب بالفعل؟")}{" "}
                      <a href={signIn}>
                        {t("Sign in and continue", "سجّل الدخول وتابع")}
                      </a>
                    </p>
                    <form className={styles.form} onSubmit={register}>
                      <label>
                        {t("Your name", "اسمك")}
                        <input
                          required
                          minLength={2}
                          maxLength={100}
                          autoComplete="name"
                          value={owner}
                          onChange={(e) => setOwner(e.target.value)}
                        />
                      </label>
                      <label>
                        {t("Restaurant name", "اسم المطعم")}
                        <input
                          required
                          minLength={2}
                          maxLength={100}
                          autoComplete="organization"
                          value={restaurant}
                          onChange={(e) => setRestaurant(e.target.value)}
                        />
                      </label>
                      <label>
                        {t(
                          "Restaurant name in Arabic (optional)",
                          "اسم المطعم بالعربية (اختياري)",
                        )}
                        <input
                          maxLength={100}
                          dir="rtl"
                          value={restaurantAr}
                          onChange={(e) => setRestaurantAr(e.target.value)}
                        />
                      </label>
                      <label>
                        {t("Work email", "البريد الإلكتروني للعمل")}
                        <input
                          type="email"
                          required
                          maxLength={254}
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                        />
                      </label>
                      <label>
                        {t(
                          "Create a password (at least 12 characters)",
                          "أنشئ كلمة مرور (١٢ حرفاً على الأقل)",
                        )}
                        <input
                          type="password"
                          required
                          minLength={12}
                          maxLength={128}
                          autoComplete="new-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                        />
                      </label>
                      <label className={styles.consent}>
                        <input
                          type="checkbox"
                          required
                          checked={consent}
                          onChange={(e) => setConsent(e.target.checked)}
                        />
                        <span>
                          {t(
                            "I agree to the subscription price and recurring billing period shown, and the ",
                            "أوافق على سعر الاشتراك وفترة التجديد الموضحين وعلى ",
                          )}
                          <a href="#subscription-billing">
                            {t("billing details", "تفاصيل الفوترة")}
                          </a>
                          {t(" and ", " و")}
                          <a
                            href="/marketing-privacy"
                            target="_blank"
                            rel="noreferrer"
                          >
                            {t("privacy notice", "إشعار الخصوصية")}
                          </a>
                          .
                        </span>
                      </label>
                      <button
                        className={styles.primary}
                        disabled={busy || !price || !ready || !quote}
                      >
                        {busy
                          ? t("Creating your account…", "جارٍ إنشاء حسابك…")
                          : t(
                              "Create account & continue",
                              "إنشاء الحساب والمتابعة",
                            )}
                      </button>
                    </form>
                  </>
                ) : (
                  <div className={styles.form}>
                    {!!billing.accounts?.length && (
                      <label>
                        {t("Restaurant subscription", "اشتراك المطعم")}
                        <select
                          value={selected}
                          onChange={(e) => setSelected(e.target.value)}
                        >
                          {billing.accounts.map((a) => (
                            <option key={a.id} value={a.id}>
                              {ar
                                ? a.location?.name_ar || a.location?.name
                                : a.location?.name || a.id}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    {!selected && (
                      <label>
                        {t("Restaurant location", "فرع المطعم")}
                        <select
                          value={location}
                          onChange={(e) => setLocation(e.target.value)}
                        >
                          <option value="">
                            {t("Select your restaurant", "اختر مطعمك")}
                          </option>
                          {billing.locations?.map((v) => (
                            <option key={v.id} value={v.id}>
                              {ar ? v.name_ar || v.name : v.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    <p className={styles.notice}>
                      {t(
                        "Your subscription renews automatically each billing period. You can cancel renewal from Manage subscription. Card details are entered securely on Stripe.",
                        "يتجدد اشتراكك تلقائياً في كل فترة فوترة. يمكنك إلغاء التجديد من إدارة الاشتراك. تُدخل بيانات البطاقة بأمان لدى Stripe.",
                      )}
                    </p>
                    <button
                      className={styles.primary}
                      disabled={
                        busy ||
                        !price ||
                        !ready ||
                        !quote ||
                        (!selected && !location)
                      }
                      onClick={() => void checkout()}
                    >
                      {busy
                        ? t("Opening secure checkout…", "جارٍ فتح الدفع الآمن…")
                        : t(
                            "Continue to secure Stripe checkout",
                            "المتابعة إلى الدفع الآمن عبر Stripe",
                          )}
                    </button>
                    <p className={styles.fine}>
                      {t(
                        "Features activate after payment confirmation. Each subscription covers one restaurant location.",
                        "تُفعّل المزايا بعد تأكيد الدفع. يشمل كل اشتراك فرع مطعم واحداً.",
                      )}
                    </p>
                  </div>
                )}
              </>
            )}
          </section>
          <aside
            id="subscription-billing"
            className={`${styles.card} ${styles.summary}`}
          >
            <h2>{t("Your package", "باقتك")}</h2>
            <div className={styles.form}>
              <label>
                {t("Plan", "الباقة")}
                <select
                  value={
                    unlocked ? account?.price?.plan_code || planCode : planCode
                  }
                  disabled={unlocked || returned || busy}
                  onChange={(e) => setPlanCode(e.target.value)}
                >
                  {activeCatalog?.plans
                    .filter((p) => p.prices.length)
                    .map((p) => (
                      <option key={p.code} value={p.code}>
                        {ar ? p.name_ar : p.name}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                {t("Billing period", "فترة الفوترة")}
                <select
                  value={
                    unlocked ? account?.price?.interval || interval : interval
                  }
                  disabled={unlocked || returned || busy}
                  onChange={(e) => setInterval(e.target.value)}
                >
                  <option value="month">{t("Monthly", "شهري")}</option>
                  <option value="year">{t("Yearly", "سنوي")}</option>
                </select>
              </label>
              {!unlocked && !returned && (
                <label>
                  {t("Promotion code (optional)", "رمز العرض (اختياري)")}
                  <input
                    value={coupon}
                    maxLength={40}
                    disabled={busy}
                    onChange={(e) => setCoupon(e.target.value)}
                  />
                </label>
              )}
            </div>
            {quoteError && !unlocked && (
              <div role="alert" className={styles.error}>
                <p>
                  {errors[quoteError] ||
                    t(
                      "We couldn’t confirm your total. Please retry before continuing.",
                      "تعذر تأكيد الإجمالي. أعد المحاولة قبل المتابعة.",
                    )}
                </p>
                <button
                  className={styles.secondary}
                  onClick={() => setQuoteRetry((n) => n + 1)}
                >
                  {t("Retry price check", "إعادة التحقق من السعر")}
                </button>
              </div>
            )}
            {!quote && !unlocked && !quoteError && (
              <p role="status">
                {t("Confirming your price…", "جارٍ تأكيد السعر…")}
              </p>
            )}
            {quote && !unlocked && quote.offer && (
              <div className={styles.notice}>
                <strong>
                  {quote.offer.code} · {t("Offer applied", "تم تطبيق العرض")}
                </strong>
                <p>
                  <s>AED {(quote.amount / 100).toFixed(2)}</s> ·{" "}
                  {t("You save", "توفر")} AED{" "}
                  {(quote.discount / 100).toFixed(2)}
                </p>
                <p>
                  {quote.offer.duration === "forever"
                    ? t("Discount on every invoice", "خصم على كل فاتورة")
                    : quote.offer.duration === "once"
                      ? t(
                          "Discount on the first invoice; subsequent invoices use the regular price.",
                          "خصم على الفاتورة الأولى؛ الفواتير التالية بالسعر المعتاد.",
                        )
                      : t(
                          `Discount for ${quote.offer.months} months; then the regular price.`,
                          `خصم لمدة ${quote.offer.months} أشهر؛ ثم السعر المعتاد.`,
                        )}
                </p>
                {quote.offer.first_purchase && (
                  <p>
                    {t(
                      "First purchase only; eligibility is checked before payment.",
                      "للشراء الأول فقط؛ يتم التحقق من الأهلية قبل الدفع.",
                    )}
                  </p>
                )}
              </div>
            )}
            {(quote || unlocked) && (
              <p className={styles.price}>
                AED{" "}
                {(
                  ((unlocked
                    ? (latestPaid?.amount_paid ?? account?.price?.amount)
                    : quote?.total) || 0) / 100
                ).toFixed(2)}
                <span className={styles.fine}>
                  {" "}
                  {unlocked && latestPaid ? (
                    t("paid on your latest invoice", "مدفوعة في آخر فاتورة")
                  ) : (
                    <>
                      /{" "}
                      {interval === "year"
                        ? t("year", "سنة")
                        : t("month", "شهر")}
                    </>
                  )}
                </span>
              </p>
            )}
            <p className={styles.fine}>
              {t(
                "Per restaurant location. Applicable taxes, guest payment-provider fees and optional setup are separate.",
                "لكل فرع مطعم. الضرائب المطبقة ورسوم مزود دفع الضيوف والإعداد الاختياري منفصلة.",
              )}
            </p>
            <ul className={styles.features}>
              {detailedFeatures(
                unlocked ? account!.features : planFeatures,
              ).map((f) => (
                <li key={f[0]}>{f[ar ? 1 : 0]}</li>
              ))}
            </ul>
            {!planFeatures.includes("ordering") && !unlocked && (
              <p className={styles.fine}>
                {t(
                  "Menu is for browsing. Guest ordering, kitchen workflows and operational reporting require Service.",
                  "باقة القائمة للتصفح. الطلبات وإدارة المطبخ وتقارير التشغيل تتطلب باقة الخدمة.",
                )}
              </p>
            )}
            <p className={styles.fine}>
              {t(
                "Subscriptions renew automatically. Cancel renewal from Manage subscription and retain access until the end of your paid term. Guest online payments require separate merchant activation.",
                "تتجدد الاشتراكات تلقائياً. ألغِ التجديد من إدارة الاشتراك مع الاحتفاظ بالوصول حتى نهاية الفترة المدفوعة. الدفع الإلكتروني للضيوف يتطلب تفعيل حساب التاجر بشكل منفصل.",
              )}
            </p>
            <a href="/#pricing">
              {t("Compare all packages", "قارن جميع الباقات")}
            </a>
          </aside>
        </div>
      )}
    </main>
  );
}
