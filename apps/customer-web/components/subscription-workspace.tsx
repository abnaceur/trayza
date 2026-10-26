"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useHallLocale } from "./use-hall-language";
import styles from "./subscription-workspace.module.css";

type Price = {
  id: string;
  plan_code: string;
  interval: "month" | "year";
  amount: number;
  features: string[];
  ready?: boolean;
};
type Plan = {
  code: string;
  name: string;
  name_ar: string;
  description: string;
  description_ar: string;
  features: string[];
  published: boolean;
  version: number;
  prices: Price[];
};
type Account = {
  id: string;
  vendor_id: string;
  status: string;
  trial_started_at: string | null;
  trial_end: string | null;
  paid_until: string | null;
  period_end: string | null;
  past_due_since: string | null;
  cancel_at_period_end: boolean;
  features: string[];
  price: Price | null;
  pending_price: Price | null;
  stripe_schedule_id?: string | null;
  sync_error: string | null;
  last_synced_at: string | null;
  location: { name: string; name_ar: string };
  invoices: {
    id: string;
    number: string;
    status: string;
    amount_due: number;
    amount_paid: number;
    currency: string;
    hosted_url: string | null;
    created_at: string;
  }[];
};
type Data = {
  mode: "sandbox" | "live";
  active_mode: string;
  admin: boolean;
  plans: Plan[];
  offers: any[];
  accounts: Account[];
  locations: { id: string; name: string; name_ar: string }[];
  commands: any[];
  settings: { secret_configured: boolean; webhook_configured: boolean } | null;
  pagination: { total: number; limit: number; offset: number };
};
class BillingError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}
async function request<T>(operation: string, body: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/staff/${operation}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(65000),
    });
  } catch {
    throw new BillingError(503, "BILLING_OPERATION_PENDING");
  }
  const data = await response.json();
  if (!response.ok)
    throw new BillingError(response.status, data.code || "FAILED");
  return data;
}
const money = (amount: number, locale: string) =>
  new Intl.NumberFormat(locale === "ar" ? "ar-AE" : "en-AE", {
    style: "currency",
    currency: "AED",
  }).format(amount / 100);
const minor = (value: string) => {
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(value)) throw new Error("PRICE");
  const [whole, fraction = ""] = value.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
};
const emptyPlan = {
  code: "",
  name: "",
  name_ar: "",
  description: "",
  description_ar: "",
  monthly: "",
  annual: "",
  ordering: true,
  reporting: true,
  published: false,
  expected_version: 0,
};
export default function SubscriptionWorkspace() {
  const [locale, setLocale] = useHallLocale(),
    ar = locale === "ar",
    t = (en: string, arabic: string) => (ar ? arabic : en);
  const [mode, setMode] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const [offset, setOffset] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [tab, setTab] = useState("accounts"),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const [reason, setReason] = useState(""),
    [password, setPassword] = useState(""),
    [vendor, setVendor] = useState(""),
    [email, setEmail] = useState("");
  const [selected, setSelected] = useState(""),
    [price, setPrice] = useState(""),
    [coupon, setCoupon] = useState("");
  const [plan, setPlan] = useState(emptyPlan),
    [confirmation, setConfirmation] = useState<any>(null);
  const [offer, setOffer] = useState({
    code: "",
    title: "",
    title_ar: "",
    kind: "percent",
    value: "20",
    duration: "once",
    months: "3",
    plans: [] as string[],
    starts: "",
    ends: "",
    limit: "100",
    first: false,
    published: false,
  });
  const confirmationRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (confirmation) {
      confirmationRef.current?.focus();
      confirmationRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }, [confirmation]);
  const pending = useRef<{ signature: string; key: string } | null>(null),
    inFlight = useRef(false);
  useEffect(() => {
    let active = true;
    setData(null);
    request<Data>("billing", {
      mode:
        mode ||
        (["sandbox", "live"].includes(
          new URLSearchParams(window.location.search).get("mode") || "",
        )
          ? new URLSearchParams(window.location.search).get("mode")
          : ""),
      offset,
    })
      .then((r) => {
        if (active) {
          setData(r);
          setError("");
          setSelected((old) =>
            r.accounts.some((a) => a.id === old)
              ? old
              : r.accounts.find(
                  (a) =>
                    a.id ===
                    new URLSearchParams(window.location.search).get("account"),
                )?.id ||
                r.accounts[0]?.id ||
                "",
          );
        }
      })
      .catch(() => {
        if (active)
          setError(
            t(
              "Sign in with a restaurant owner or platform administrator account. If you are already signed in, try refreshing.",
              "سجّل الدخول بحساب مالك مطعم أو مسؤول منصة. إذا كنت مسجلاً بالفعل فحاول التحديث.",
            ),
          );
      });
    return () => {
      active = false;
    };
  }, [mode, offset, refresh]);
  const account = data?.accounts.find((a) => a.id === selected);
  const prices =
    data?.plans.filter((p) => p.published).flatMap((p) => p.prices) || [];
  const date = (value: string | null) =>
    value
      ? new Date(value).toLocaleDateString(ar ? "ar-AE" : "en-GB", {
          timeZone: "Asia/Dubai",
        })
      : "—";
  const featureLabel = (value: string) =>
    ({
      menu: t("Digital menu", "القائمة الرقمية"),
      ordering: t("Ordering and kitchen workflow", "الطلبات وإدارة المطبخ"),
      reporting: t("Operational reporting", "تقارير التشغيل"),
    })[value] || value;
  const statusLabel = (value: string) =>
    ({
      pending: t("Awaiting setup", "بانتظار الإعداد"),
      trialing: t("Trial", "تجريبي"),
      active: t("Active", "نشط"),
      past_due: t("Payment overdue", "الدفع متأخر"),
      paused: t("Paused", "متوقف مؤقتاً"),
      canceled: t("Cancelled", "ملغى"),
      unpaid: t("Unpaid", "غير مدفوع"),
      incomplete: t("Payment required", "الدفع مطلوب"),
      incomplete_expired: t("Checkout expired", "انتهت مهلة الدفع"),
    })[value] || value;
  const errors: Record<string, string> = {
    BILLING_COUPON_UNAVAILABLE: t(
      "This code is expired or does not apply to the selected plan.",
      "هذا الرمز منتهي أو لا ينطبق على الباقة المختارة.",
    ),
    BILLING_OPERATION_PENDING: t(
      "This action is still being confirmed. Keep the same details and retry, or check Activity for its status.",
      "لا يزال تأكيد الإجراء جارياً. أعد المحاولة بنفس التفاصيل أو تحقق من سجل النشاط.",
    ),
    BILLING_CREDENTIALS_REQUIRED: t(
      "Configure Stripe credentials in Billing settings first.",
      "اضبط بيانات Stripe في إعدادات الفوترة أولاً.",
    ),
    BILLING_PROVIDER_REQUEST_REJECTED: t(
      "Stripe did not accept the request. Check your account configuration and the selected billing details.",
      "لم يقبل Stripe الطلب. تحقق من إعدادات الحساب وتفاصيل الفوترة.",
    ),
    BILLING_SUBSCRIPTION_EXISTS: t(
      "This location already has a subscription. Use billing management or change its plan.",
      "لهذا الفرع اشتراك بالفعل. استخدم إدارة الفوترة أو غيّر الباقة.",
    ),
    BILLING_PLAN_CHANGED: t(
      "This plan changed. Refresh and edit the latest version.",
      "تغيرت الباقة. حدّث الصفحة وعدّل أحدث إصدار.",
    ),
    BILLING_CHANGE_AFTER_TRIAL: t(
      "Downgrades can be scheduled once the trial finishes.",
      "يمكن جدولة تخفيض الباقة بعد انتهاء التجربة.",
    ),
    BILLING_SCHEDULE_EXISTS: t(
      "A plan change is already scheduled. Resume the current plan to remove that scheduled change first.",
      "تمت جدولة تغيير باقة بالفعل. استأنف الباقة الحالية لإزالة التغيير أولاً.",
    ),
    BILLING_REVIEW_REQUIRED: t(
      "This operation needs a platform administrator to reconcile it with Stripe before retrying.",
      "يحتاج هذا الإجراء إلى مراجعة مسؤول المنصة ومطابقته مع Stripe قبل إعادة المحاولة.",
    ),
  };
  async function run(command: any, retry?: { key: string; reason: string }) {
    if (!data || inFlight.current) return;
    const administrative = [
      "plan",
      "publish",
      "offer",
      "disable_offer",
      "enroll",
      "trial",
      "resolve_review",
    ].includes(command.action);
    if (
      administrative &&
      (!password || (retry?.reason || reason).trim().length < 3)
    ) {
      setError(
        t(
          "Enter your current password and a reason for this administrative change.",
          "أدخل كلمة مرورك الحالية وسبب التغيير الإداري.",
        ),
      );
      return;
    }
    const changeReason =
      retry?.reason ||
      reason.trim() ||
      `Restaurant subscription ${command.action}`;
    const signature = JSON.stringify({
      command,
      mode: data.mode,
      reason: changeReason,
    });
    if (retry || !pending.current || pending.current.signature !== signature)
      pending.current = { signature, key: retry?.key || crypto.randomUUID() };
    inFlight.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await request<{ url?: string; scheduled?: boolean }>(
        "billing-save",
        {
          key: pending.current.key,
          mode: data.mode,
          reason: changeReason,
          ...(administrative ? { password } : {}),
          command,
        },
      );
      setPassword("");
      setReason("");
      setConfirmation(null);
      pending.current = null;
      if (command.action === "plan") setPlan(emptyPlan);
      if (result.url) {
        const u = new URL(result.url);
        if (
          u.protocol !== "https:" ||
          !["checkout.stripe.com", "billing.stripe.com"].includes(u.hostname)
        )
          throw new Error();
        window.location.assign(result.url);
        return;
      }
      setMessage(
        result.scheduled
          ? t(
              "Plan change scheduled for the next renewal.",
              "تمت جدولة تغيير الباقة عند التجديد القادم.",
            )
          : t(
              "Saved. Your subscription status will update after Stripe confirms the change.",
              "تم الحفظ. يُؤكّد الوصول للاشتراك من Stripe وليس من صفحة العودة.",
            ),
      );
      setRefresh((v) => v + 1);
    } catch (e) {
      const err = e as BillingError;
      if (
        err.status >= 400 &&
        err.status < 500 &&
        !["BILLING_OPERATION_PENDING", "BILLING_REVIEW_REQUIRED"].includes(
          err.code,
        )
      )
        pending.current = null;
      setError(
        errors[err.code] ||
          ([401, 403].includes(err.status)
            ? t(
                "Your session or password could not be verified. Sign in again if needed.",
                "تعذر التحقق من الجلسة أو كلمة المرور. سجّل الدخول مجدداً إذا لزم الأمر.",
              )
            : t(
                "The action could not be confirmed. Refresh or retry with the same details.",
                "تعذر تأكيد الإجراء. حدّث الصفحة أو أعد المحاولة بنفس التفاصيل.",
              )),
      );
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  }
  function savePlan(event: FormEvent) {
    event.preventDefault();
    try {
      void run({
        action: "plan",
        code: plan.code,
        name: plan.name,
        name_ar: plan.name_ar,
        description: plan.description,
        description_ar: plan.description_ar,
        expected_version: plan.expected_version,
        published: plan.published,
        monthly: plan.monthly ? minor(plan.monthly) : null,
        annual: plan.annual ? minor(plan.annual) : null,
        features: [
          "menu",
          ...(plan.ordering ? ["ordering"] : []),
          ...(plan.reporting ? ["reporting"] : []),
        ],
      });
    } catch {
      setError(
        t(
          "Enter valid AED prices with at most two decimal places.",
          "أدخل أسعاراً صحيحة بالدرهم بمنزلتين عشريتين كحد أقصى.",
        ),
      );
    }
  }
  function saveOffer(event: FormEvent) {
    event.preventDefault();
    try {
      void run({
        action: "offer",
        code: offer.code,
        title: offer.title,
        title_ar: offer.title_ar,
        kind: offer.kind,
        value:
          offer.kind === "amount" ? minor(offer.value) : Number(offer.value),
        duration: offer.duration,
        months: offer.duration === "repeating" ? Number(offer.months) : null,
        plan_codes: offer.plans,
        starts_at: new Date(offer.starts).toISOString(),
        ends_at: new Date(offer.ends).toISOString(),
        max_redemptions: Number(offer.limit),
        first_purchase: offer.first,
        published: offer.published,
      });
    } catch {
      setError(
        t(
          "Check the offer dates and discount amount.",
          "تحقق من تواريخ العرض وقيمة الخصم.",
        ),
      );
    }
  }
  return (
    <main
      className={styles.page}
      id="main"
      dir={ar ? "rtl" : "ltr"}
      lang={locale}
    >
      <div className={styles.bar}>
        <a href="/staff">{t("Staff workspace", "مساحة الموظفين")}</a>
        <button onClick={() => setLocale(ar ? "en" : "ar")}>
          {ar ? "English" : "العربية"}
        </button>
      </div>
      <h1>{t("Subscriptions", "الاشتراكات")}</h1>
      <p>
        {t(
          "Manage Trayza plans and billing for each restaurant location.",
          "أدِر باقات Trayza والفوترة لكل فرع مطعم.",
        )}
      </p>
      <div className={styles.actions}>
        <button disabled={busy} onClick={() => setRefresh((v) => v + 1)}>
          {t("Refresh", "تحديث")}
        </button>
        {data?.admin && (
          <>
            <a href="/billing-settings">
              {t("Stripe settings", "إعدادات Stripe")}
            </a>
            <label>
              {t("Environment", "البيئة")}{" "}
              <select
                disabled={busy}
                value={data.mode}
                onChange={(e) => {
                  setMode(e.target.value);
                  setOffset(0);
                  setSelected("");
                  setPrice("");
                  setConfirmation(null);
                  setPassword("");
                  pending.current = null;
                }}
              >
                <option value="sandbox">Sandbox / تجريبي</option>
                <option value="live">Live / مباشر</option>
              </select>
            </label>
          </>
        )}
      </div>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className={styles.success} role="status">
          {message}
        </p>
      )}
      {!data && !error && (
        <p role="status">{t("Loading billing…", "جارٍ تحميل الفوترة…")}</p>
      )}
      {data && (
        <>
          <p className={styles.note}>
            {data.mode === "sandbox"
              ? t(
                  "Sandbox payments use test cards and do not move real money.",
                  "المدفوعات التجريبية تستخدم بطاقات اختبار ولا تنقل أموالاً حقيقية.",
                )
              : t(
                  "Live billing: confirmed actions can create real charges.",
                  "فوترة مباشرة: قد تؤدي الإجراءات المؤكدة إلى خصم مبالغ حقيقية.",
                )}{" "}
            {data.mode !== data.active_mode &&
              t(
                "This environment does not control restaurant feature access.",
                "هذه البيئة لا تتحكم في صلاحيات ميزات المطعم.",
              )}
          </p>
          <nav
            className={styles.actions}
            aria-label={t("Billing sections", "أقسام الفوترة")}
          >
            {[
              ["accounts", "Locations", "الفروع"],
              ["plans", "Plans", "الباقات"],
              ["offers", "Offers & coupons", "العروض والقسائم"],
              ["activity", "Activity", "النشاط"],
            ]
              .filter(
                ([id]) => data.admin || ["accounts", "activity"].includes(id),
              )
              .map(([id, en, arabic]) => (
                <button
                  key={id}
                  aria-pressed={tab === id}
                  onClick={() => setTab(id)}
                >
                  {t(en, arabic)}
                </button>
              ))}
          </nav>
          {data.admin && (
            <>
              {(!data.settings?.secret_configured ||
                !data.settings.webhook_configured) && (
                <p className={styles.error}>
                  {t(
                    "Configure the API key and webhook signing secret in Stripe settings before accepting subscriptions.",
                    "اضبط مفتاح API وسر توقيع Webhook في إعدادات Stripe قبل قبول الاشتراكات.",
                  )}
                </p>
              )}

              <details className={styles.auth} open>
                <summary>
                  {t(
                    "Confirm administrative changes",
                    "تأكيد التغييرات الإدارية",
                  )}
                </summary>
                <label>
                  {t("Reason for change", "سبب التغيير")}
                  <input
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    minLength={3}
                    maxLength={500}
                  />
                </label>
                <label>
                  {t("Your current password", "كلمة مرورك الحالية")}
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    maxLength={1024}
                  />
                </label>
              </details>
            </>
          )}
          {tab === "accounts" && (
            <>
              {data.admin && (
                <form
                  className={styles.panel}
                  onSubmit={(e) => {
                    e.preventDefault();
                    setConfirmation({
                      action: "enroll",
                      vendor_id: vendor,
                      email,
                    });
                  }}
                >
                  <h2>
                    {t("Enroll a restaurant location", "إضافة فرع إلى الفوترة")}
                  </h2>
                  <p className={styles.note}>
                    {t(
                      "Enrollment ends legacy access for this location in the active billing environment. Start its trial when the menu and team are ready.",
                      "الإضافة تنهي الوصول السابق لهذا الفرع في بيئة الفوترة النشطة. ابدأ تجربته عندما تكون القائمة والفريق جاهزين.",
                    )}
                  </p>
                  <label>
                    {t("Restaurant location", "فرع المطعم")}
                    <select
                      required
                      value={vendor}
                      onChange={(e) => setVendor(e.target.value)}
                    >
                      <option value="">
                        {t("Choose a location", "اختر فرعاً")}
                      </option>
                      {data.locations.map((v) => (
                        <option key={v.id} value={v.id}>
                          {ar ? v.name_ar || v.name : v.name || v.id}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {t("Billing email", "البريد الإلكتروني للفوترة")}
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </label>
                  <button type="submit" disabled={busy}>
                    {t("Review enrollment", "مراجعة الإضافة")}
                  </button>
                </form>
              )}
              <section className={styles.panel}>
                <h2>{t("Your subscriptions", "اشتراكاتك")}</h2>
                {!data.accounts.length ? (
                  <p>
                    {t(
                      "No enrolled locations. Contact the platform administrator to start your subscription.",
                      "لا توجد فروع مضافة. تواصل مع مسؤول المنصة لبدء اشتراكك.",
                    )}
                  </p>
                ) : (
                  <label>
                    {t("Select subscription", "اختر الاشتراك")}
                    <select
                      value={selected}
                      onChange={(e) => {
                        setSelected(e.target.value);
                        setPrice("");
                        setConfirmation(null);
                      }}
                    >
                      {data.accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {ar
                            ? a.location?.name_ar || a.location?.name
                            : a.location?.name || a.vendor_id}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {account && (
                  <>
                    <div className={styles.bar}>
                      <strong>
                        {ar
                          ? account.location?.name_ar || account.location?.name
                          : account.location?.name}
                      </strong>
                      <span className={styles.status}>
                        {statusLabel(account.status)}
                      </span>
                    </div>
                    <dl>
                      <dt>{t("Current plan", "الباقة الحالية")}</dt>
                      <dd>
                        {data.plans.find(
                          (p) => p.code === account.price?.plan_code,
                        )?.[ar ? "name_ar" : "name"] || "—"}
                      </dd>
                      <dt>{t("Price", "السعر")}</dt>
                      <dd>
                        {account.price
                          ? `${money(account.price.amount, locale)} / ${account.price.interval === "year" ? t("year", "سنة") : t("month", "شهر")}`
                          : "—"}
                      </dd>
                      <dt>{t("Trial ends", "نهاية التجربة")}</dt>
                      <dd>{date(account.trial_end)}</dd>
                      <dt>
                        {account.cancel_at_period_end
                          ? t("Access ends", "انتهاء الوصول")
                          : t("Next renewal", "التجديد القادم")}
                      </dt>
                      <dd>{date(account.period_end)}</dd>
                    </dl>
                    {account.past_due_since && (
                      <p role="status">
                        {t(
                          "Update your payment method. The renewal grace period ends on ",
                          "حدّث وسيلة الدفع. تنتهي مهلة التجديد في ",
                        )}
                        {date(
                          new Date(
                            new Date(account.past_due_since).getTime() +
                              7 * 86400000,
                          ).toISOString(),
                        )}
                      </p>
                    )}
                    {account.pending_price && (
                      <p>
                        {t("Scheduled plan: ", "الباقة المجدولة: ")}
                        {account.pending_price.plan_code} ·{" "}
                        {date(account.period_end)}
                      </p>
                    )}
                    <p>
                      {t("Available features: ", "الميزات المتاحة: ")}
                      {account.features.map(featureLabel).join(" · ") ||
                        t("Billing access only", "الوصول للفوترة فقط")}
                    </p>
                    {account.sync_error && (
                      <p className={styles.error}>
                        {t(
                          "Billing synchronization needs attention. Refresh after checking Stripe settings.",
                          "مزامنة الفوترة تحتاج إلى متابعة. حدّث بعد التحقق من إعدادات Stripe.",
                        )}
                      </p>
                    )}
                    <div className={styles.actions}>
                      <button
                        disabled={busy}
                        onClick={() =>
                          void run({ action: "portal", account_id: account.id })
                        }
                      >
                        {t(
                          "Manage payment methods & invoices",
                          "إدارة وسائل الدفع والفواتير",
                        )}
                      </button>
                      <button
                        disabled={busy}
                        onClick={() =>
                          void run({ action: "sync", account_id: account.id })
                        }
                      >
                        {t("Sync subscription", "مزامنة الاشتراك")}
                      </button>
                      {["active", "trialing", "past_due", "paused"].includes(
                        account.status,
                      ) &&
                        !account.cancel_at_period_end && (
                          <button
                            disabled={busy}
                            onClick={() =>
                              setConfirmation({
                                action: "cancel",
                                account_id: account.id,
                              })
                            }
                          >
                            {account.status === "paused"
                              ? t(
                                  "Cancel paused subscription",
                                  "إلغاء الاشتراك المتوقف",
                                )
                              : t("Cancel at renewal", "الإلغاء عند التجديد")}
                          </button>
                        )}
                      {(account.cancel_at_period_end ||
                        account.stripe_schedule_id ||
                        account.pending_price ||
                        account.status === "paused") && (
                        <button
                          disabled={busy}
                          onClick={() =>
                            setConfirmation({
                              action: "resume",
                              account_id: account.id,
                            })
                          }
                        >
                          {t("Resume current plan", "استئناف الباقة الحالية")}
                        </button>
                      )}
                    </div>
                    <label>
                      {t(
                        "Choose a plan and billing period",
                        "اختر الباقة وفترة الفوترة",
                      )}
                      <select
                        value={price}
                        onChange={(e) => setPrice(e.target.value)}
                      >
                        <option value="">
                          {t("Select a price", "اختر سعراً")}
                        </option>
                        {prices.map((p) => (
                          <option key={p.id} value={p.id}>
                            {
                              data.plans.find((x) => x.code === p.plan_code)?.[
                                ar ? "name_ar" : "name"
                              ]
                            }{" "}
                            · {money(p.amount, locale)} /{" "}
                            {p.interval === "year"
                              ? t("year", "سنة")
                              : t("month", "شهر")}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {t(
                        "Promotion code (new subscription)",
                        "رمز العرض (اشتراك جديد)",
                      )}
                      <input
                        value={coupon}
                        onChange={(e) => setCoupon(e.target.value)}
                        maxLength={40}
                      />
                    </label>
                    <div className={styles.actions}>
                      {["pending", "canceled", "incomplete_expired"].includes(
                        account.status,
                      ) && (
                        <button
                          disabled={busy || !price}
                          onClick={() =>
                            setConfirmation({
                              action: "checkout",
                              account_id: account.id,
                              price_id: price,
                              promotion_code: coupon,
                            })
                          }
                        >
                          {t("Subscribe with Stripe", "اشترك عبر Stripe")}
                        </button>
                      )}
                      {["active", "trialing"].includes(account.status) && (
                        <button
                          disabled={busy || !price}
                          onClick={() =>
                            setConfirmation({
                              action: "change",
                              account_id: account.id,
                              price_id: price,
                            })
                          }
                        >
                          {t("Change plan", "تغيير الباقة")}
                        </button>
                      )}
                      {data.admin && !account.trial_started_at && (
                        <button
                          disabled={busy || !price}
                          onClick={() =>
                            setConfirmation({
                              action: "trial",
                              account_id: account.id,
                              price_id: price,
                            })
                          }
                        >
                          {t("Start 14-day trial", "بدء تجربة 14 يوماً")}
                        </button>
                      )}
                    </div>
                    <p className={styles.note}>
                      {t(
                        "Upgrades are confirmed in Stripe with immediate proration. Downgrades start at renewal and end existing discounts. Cancellation preserves access through the paid period. Resume removes any scheduled plan change.",
                        "تُؤكد الترقيات في Stripe مع احتساب فرق السعر فوراً. يبدأ تخفيض الباقة عند التجديد وينهي الخصومات الحالية. الإلغاء يحافظ على الوصول خلال الفترة المدفوعة. الاستئناف يزيل أي تغيير مجدول للباقة.",
                      )}
                    </p>
                    <h3>{t("Invoices", "الفواتير")}</h3>
                    <div className={styles.scroll}>
                      <table className={styles.table}>
                        <thead>
                          <tr>
                            <th>{t("Invoice", "الفاتورة")}</th>
                            <th>{t("Status", "الحالة")}</th>
                            <th>{t("Amount", "المبلغ")}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {account.invoices.map((i) => (
                            <tr key={i.id}>
                              <td>
                                {i.hosted_url ? (
                                  <a
                                    href={i.hosted_url}
                                    target="_blank"
                                    rel="noreferrer"
                                  >
                                    {i.number || date(i.created_at)}
                                  </a>
                                ) : (
                                  i.number || date(i.created_at)
                                )}
                              </td>
                              <td>{i.status}</td>
                              <td>{money(i.amount_due, locale)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
                <div className={styles.actions}>
                  <button
                    disabled={busy || offset === 0}
                    onClick={() => setOffset(Math.max(0, offset - 24))}
                  >
                    {t("Previous", "السابق")}
                  </button>
                  <span>
                    {Math.floor(offset / 24) + 1} /{" "}
                    {Math.max(1, Math.ceil(data.pagination.total / 24))}
                  </span>
                  <button
                    disabled={busy || offset + 24 >= data.pagination.total}
                    onClick={() => setOffset(offset + 24)}
                  >
                    {t("Next", "التالي")}
                  </button>
                </div>
              </section>
              {!!data.offers.filter((o) => o.active && o.published).length && (
                <section className={styles.panel}>
                  <h2>{t("Available offers", "العروض المتاحة")}</h2>
                  {data.offers
                    .filter((o) => o.active && o.published)
                    .map((o) => (
                      <p key={o.id}>
                        {ar ? o.title_ar : o.title} · <strong>{o.code}</strong>{" "}
                        · {t("Ends", "ينتهي")} {date(o.ends_at)}
                      </p>
                    ))}
                </section>
              )}
            </>
          )}
          {data.admin && tab === "plans" && (
            <>
              <div className={styles.grid}>
                {data.plans.map((p) => (
                  <section className={styles.panel} key={p.code}>
                    <h2>{ar ? p.name_ar : p.name}</h2>
                    <p>
                      {p.published
                        ? t("Published", "منشور")
                        : t("Draft", "مسودة")}
                    </p>
                    {p.prices.map((v) => (
                      <p key={v.id}>
                        {money(v.amount, locale)} / {v.interval} ·{" "}
                        {v.ready
                          ? t("Synced to Stripe", "تمت المزامنة مع Stripe")
                          : t("Awaiting Stripe sync", "بانتظار مزامنة Stripe")}
                      </p>
                    ))}
                    <div className={styles.actions}>
                      <button
                        onClick={() =>
                          setPlan({
                            code: p.code,
                            name: p.name,
                            name_ar: p.name_ar,
                            description: p.description,
                            description_ar: p.description_ar,
                            monthly: String(
                              (p.prices.find((x) => x.interval === "month")
                                ?.amount || 0) / 100 || "",
                            ),
                            annual: String(
                              (p.prices.find((x) => x.interval === "year")
                                ?.amount || 0) / 100 || "",
                            ),
                            ordering: p.features.includes("ordering"),
                            reporting: p.features.includes("reporting"),
                            published: p.published,
                            expected_version: p.version,
                          })
                        }
                      >
                        {t("Edit", "تعديل")}
                      </button>
                      <button
                        disabled={busy}
                        onClick={() =>
                          void run({ action: "publish", plan_code: p.code })
                        }
                      >
                        {t("Sync prices to Stripe", "مزامنة الأسعار مع Stripe")}
                      </button>
                    </div>
                  </section>
                ))}
              </div>
              <form className={styles.panel} onSubmit={savePlan}>
                <h2>
                  {plan.expected_version
                    ? t("Edit plan", "تعديل الباقة")
                    : t("Create plan", "إنشاء باقة")}
                </h2>
                <p>
                  {t(
                    "New prices apply to new subscriptions. Existing customers retain their price and features until they change plans.",
                    "تسري الأسعار الجديدة على الاشتراكات الجديدة. يحتفظ العملاء الحاليون بأسعارهم وميزاتهم حتى تغيير الباقة.",
                  )}
                </p>
                {(
                  [
                    ["code", "Plan code", "رمز الباقة"],
                    ["name", "English name", "الاسم بالإنجليزية"],
                    ["name_ar", "Arabic name", "الاسم بالعربية"],
                    ["description", "English description", "الوصف بالإنجليزية"],
                    ["description_ar", "Arabic description", "الوصف بالعربية"],
                    ["monthly", "Monthly price (AED)", "السعر الشهري (درهم)"],
                    ["annual", "Yearly total (AED)", "المجموع السنوي (درهم)"],
                  ] as const
                ).map(([field, en, arabic]) => (
                  <label key={field}>
                    {t(en, arabic)}
                    <input
                      value={plan[field]}
                      disabled={field === "code" && plan.expected_version > 0}
                      required={["code", "name", "name_ar"].includes(field)}
                      onChange={(e) =>
                        setPlan({ ...plan, [field]: e.target.value })
                      }
                      dir={field.endsWith("_ar") ? "rtl" : undefined}
                    />
                  </label>
                ))}
                <p className={styles.note}>
                  {t(
                    "Leave both prices blank for a quote-only plan. Digital menu access is included in every plan.",
                    "اترك السعرين فارغين لباقة تتطلب عرض سعر. الوصول للقائمة الرقمية مشمول في كل باقة.",
                  )}
                </p>
                {(
                  [
                    ["ordering", "Ordering and kitchen", "الطلبات والمطبخ"],
                    ["reporting", "Reporting", "التقارير"],
                    [
                      "published",
                      "Publish on pricing page",
                      "النشر في صفحة الأسعار",
                    ],
                  ] as const
                ).map(([field, en, arabic]) => (
                  <label className={styles.check} key={field}>
                    <input
                      type="checkbox"
                      checked={plan[field]}
                      onChange={(e) =>
                        setPlan({ ...plan, [field]: e.target.checked })
                      }
                    />
                    {t(en, arabic)}
                  </label>
                ))}
                <div className={styles.actions}>
                  <button type="submit" disabled={busy}>
                    {t("Save plan", "حفظ الباقة")}
                  </button>
                  <button type="button" onClick={() => setPlan(emptyPlan)}>
                    {t("New plan", "باقة جديدة")}
                  </button>
                </div>
              </form>
            </>
          )}
          {data.admin && tab === "offers" && (
            <>
              <div className={styles.grid}>
                {data.offers.map((o) => (
                  <section className={styles.panel} key={o.id}>
                    <h2>{ar ? o.title_ar : o.title}</h2>
                    <strong>{o.code}</strong>
                    <p>
                      {o.kind === "percent"
                        ? `${o.value}%`
                        : money(o.value, locale)}{" "}
                      · {o.duration} · {date(o.ends_at)}
                    </p>
                    <p>
                      {o.active ? t("Active", "نشط") : t("Disabled", "معطّل")}
                    </p>
                    <button
                      disabled={busy || !o.active}
                      onClick={() =>
                        setConfirmation({
                          action: "disable_offer",
                          offer_id: o.id,
                        })
                      }
                    >
                      {t("Disable code", "تعطيل الرمز")}
                    </button>
                  </section>
                ))}
              </div>
              <form className={styles.panel} onSubmit={saveOffer}>
                <h2>{t("Create offer and coupon", "إنشاء عرض وقسيمة")}</h2>
                {(
                  [
                    ["code", "Promotion code", "رمز العرض"],
                    ["title", "English title", "العنوان بالإنجليزية"],
                    ["title_ar", "Arabic title", "العنوان بالعربية"],
                  ] as const
                ).map(([field, en, arabic]) => (
                  <label key={field}>
                    {t(en, arabic)}
                    <input
                      required
                      value={offer[field]}
                      onChange={(e) =>
                        setOffer({ ...offer, [field]: e.target.value })
                      }
                    />
                  </label>
                ))}
                <label>
                  {t("Discount type", "نوع الخصم")}
                  <select
                    value={offer.kind}
                    onChange={(e) =>
                      setOffer({ ...offer, kind: e.target.value })
                    }
                  >
                    <option value="percent">
                      {t("Percentage", "نسبة مئوية")}
                    </option>
                    <option value="amount">
                      {t("Fixed AED amount", "مبلغ ثابت بالدرهم")}
                    </option>
                  </select>
                </label>
                <label>
                  {t("Discount value", "قيمة الخصم")}
                  <input
                    required
                    value={offer.value}
                    onChange={(e) =>
                      setOffer({ ...offer, value: e.target.value })
                    }
                  />
                </label>
                <label>
                  {t("Duration", "المدة")}
                  <select
                    value={offer.duration}
                    onChange={(e) =>
                      setOffer({ ...offer, duration: e.target.value })
                    }
                  >
                    <option value="once">
                      {t("First invoice", "الفاتورة الأولى")}
                    </option>
                    <option value="repeating">
                      {t("Number of months", "عدد الأشهر")}
                    </option>
                    <option value="forever">
                      {t("Every invoice", "كل فاتورة")}
                    </option>
                  </select>
                </label>
                {offer.duration === "repeating" && (
                  <label>
                    {t("Months", "الأشهر")}
                    <input
                      type="number"
                      min={1}
                      max={36}
                      value={offer.months}
                      onChange={(e) =>
                        setOffer({ ...offer, months: e.target.value })
                      }
                    />
                  </label>
                )}
                <label>
                  {t("Starts (your local time)", "يبدأ (بتوقيتك المحلي)")}
                  <input
                    required
                    type="datetime-local"
                    value={offer.starts}
                    onChange={(e) =>
                      setOffer({ ...offer, starts: e.target.value })
                    }
                  />
                </label>
                <label>
                  {t("Expires (your local time)", "ينتهي (بتوقيتك المحلي)")}
                  <input
                    required
                    type="datetime-local"
                    value={offer.ends}
                    onChange={(e) =>
                      setOffer({ ...offer, ends: e.target.value })
                    }
                  />
                </label>
                <label>
                  {t("Maximum redemptions", "الحد الأقصى للاستخدام")}
                  <input
                    required
                    type="number"
                    min={1}
                    max={100000}
                    value={offer.limit}
                    onChange={(e) =>
                      setOffer({ ...offer, limit: e.target.value })
                    }
                  />
                </label>
                <h3>{t("Eligible plans", "الباقات المؤهلة")}</h3>
                {data.plans.map((p) => (
                  <label className={styles.check} key={p.code}>
                    <input
                      type="checkbox"
                      checked={offer.plans.includes(p.code)}
                      onChange={(e) =>
                        setOffer({
                          ...offer,
                          plans: e.target.checked
                            ? [...offer.plans, p.code]
                            : offer.plans.filter((v) => v !== p.code),
                        })
                      }
                    />
                    {ar ? p.name_ar : p.name}
                  </label>
                ))}
                <label className={styles.check}>
                  <input
                    type="checkbox"
                    checked={offer.first}
                    onChange={(e) =>
                      setOffer({ ...offer, first: e.target.checked })
                    }
                  />
                  {t("First purchase only", "لأول عملية شراء فقط")}
                </label>
                <label className={styles.check}>
                  <input
                    type="checkbox"
                    checked={offer.published}
                    onChange={(e) =>
                      setOffer({ ...offer, published: e.target.checked })
                    }
                  />
                  {t("Show on pricing page", "العرض في صفحة الأسعار")}
                </label>
                <p>
                  {t(
                    "Shows a discount badge and promotion code on eligible plan cards while the offer is active.",
                    "يعرض شارة الخصم ورمز العرض على بطاقات الباقات المؤهلة خلال فترة سريان العرض.",
                  )}
                </p>
                <button type="submit" disabled={busy || !offer.plans.length}>
                  {t("Create coupon", "إنشاء القسيمة")}
                </button>
              </form>
            </>
          )}
          {tab === "activity" && (
            <section className={styles.panel}>
              <h2>{t("Billing activity", "نشاط الفوترة")}</h2>
              {data.commands.map((c) => (
                <article key={c.id}>
                  <h3>
                    {c.payload?.command.action ||
                      t("Billing change", "تغيير فوترة")}{" "}
                    · {c.status}
                  </h3>
                  <p>
                    {c.payload?.reason} · {date(c.created_at)}
                  </p>
                  {c.error_code && (
                    <p>
                      {errors[c.error_code] ||
                        t(
                          "Check Stripe and retry the operation.",
                          "تحقق من Stripe وأعد محاولة الإجراء.",
                        )}
                    </p>
                  )}
                  {data.admin && c.status === "review" && (
                    <button
                      disabled={busy}
                      onClick={() =>
                        setConfirmation({
                          action: "resolve_review",
                          command_id: c.id,
                          provider_checked: true,
                        })
                      }
                    >
                      {t("Resolve after Stripe review", "حل بعد مراجعة Stripe")}
                    </button>
                  )}
                  {c.status === "pending" && c.can_retry && c.payload && (
                    <button
                      disabled={busy}
                      onClick={() =>
                        void run(c.payload.command, {
                          key: c.id,
                          reason: c.payload.reason,
                        })
                      }
                    >
                      {t(
                        "Retry pending action",
                        "إعادة محاولة الإجراء المعلّق",
                      )}
                    </button>
                  )}
                </article>
              ))}
            </section>
          )}
          {confirmation && (
            <section
              ref={confirmationRef}
              tabIndex={-1}
              className={styles.panel}
              role="region"
              aria-label={t("Confirm billing action", "تأكيد إجراء الفوترة")}
            >
              <h2>{t("Review and confirm", "راجع وأكّد")}</h2>
              <p>
                {confirmation.action === "resolve_review"
                  ? t(
                      "Confirm only after inspecting this operation in the Stripe Dashboard and resolving any incomplete changes. This closes the retry record; it does not undo Stripe charges or subscriptions. Sync the location before starting another action.",
                      "أكّد فقط بعد مراجعة الإجراء في لوحة Stripe ومعالجة أي تغييرات غير مكتملة. يُغلق هذا سجل إعادة المحاولة ولا يلغي رسوماً أو اشتراكات في Stripe. زامن الفرع قبل إجراء آخر.",
                    )
                  : confirmation.action === "trial"
                    ? t(
                        "Start this location’s 14-day trial now. Add a payment method in Stripe before it ends to continue automatically.",
                        "ابدأ تجربة هذا الفرع لمدة 14 يوماً الآن. أضف وسيلة دفع في Stripe قبل انتهائها للاستمرار تلقائياً.",
                      )
                    : confirmation.action === "cancel"
                      ? t(
                          "Cancel renewal at the end of the current billing period? A paused trial with no paid period ends immediately.",
                          "هل تريد إلغاء التجديد في نهاية فترة الفوترة الحالية؟ تنتهي التجربة المتوقفة فوراً إذا لم تتبقَّ فترة مدفوعة.",
                        )
                      : confirmation.action === "enroll"
                        ? t(
                            "Enroll this location now? It will need an active subscription or trial for plan features.",
                            "هل تريد إضافة هذا الفرع الآن؟ سيحتاج إلى اشتراك نشط أو تجربة للوصول لميزات الباقة.",
                          )
                        : confirmation.action === "change"
                          ? t(
                              "Change to the selected plan? Stripe will confirm upgrade charges; downgrades start at renewal.",
                              "هل تريد التغيير إلى الباقة المحددة؟ سيؤكد Stripe رسوم الترقية؛ يبدأ التخفيض عند التجديد.",
                            )
                          : t(
                              "Confirm this billing action. Any payment details will be confirmed on Stripe.",
                              "أكّد إجراء الفوترة. سيتم تأكيد أي تفاصيل دفع على Stripe.",
                            )}
              </p>
              <div className={styles.actions}>
                <button disabled={busy} onClick={() => void run(confirmation)}>
                  {busy
                    ? t("Confirming…", "جارٍ التأكيد…")
                    : t("Confirm action", "تأكيد الإجراء")}
                </button>
                <button disabled={busy} onClick={() => setConfirmation(null)}>
                  {t("Go back", "رجوع")}
                </button>
              </div>
            </section>
          )}
        </>
      )}
    </main>
  );
}
