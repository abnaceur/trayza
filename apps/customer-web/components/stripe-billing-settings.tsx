"use client";
import { useEffect, useRef, useState } from "react";
import { operationCall, OperationError } from "../lib/operations-client";
import { useHallLocale } from "./use-hall-language";
import styles from "./stripe-billing-settings.module.css";

type Settings = {
  mode: "sandbox" | "live";
  version: number;
  key_id: string;
  secret_configured: boolean;
  webhook_configured: boolean;
  storage_ready: boolean;
  updated_at: string | null;
};

export default function StripeBillingSettings() {
  const [locale, setLocale] = useHallLocale(),
    ar = locale === "ar";
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const [mode, setMode] = useState<"sandbox" | "live">("sandbox");
  const [data, setData] = useState<Settings | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [keyId, setKeyId] = useState("");
  const [secret, setSecret] = useState("");
  const [webhook, setWebhook] = useState("");
  const [password, setPassword] = useState("");
  const [reason, setReason] = useState("");
  const [clear, setClear] = useState(false);
  const requestKey = useRef<string | null>(null);
  const inFlight = useRef(false);

  useEffect(() => {
    let active = true;
    operationCall<Settings>("stripe-billing", { mode })
      .then((result) => {
        if (!active) return;
        setData(result);
        setKeyId(result.key_id);
        setError(null);
        requestKey.current = null;
      })
      .catch((e: OperationError) => {
        if (active) {
          setData(null);
          setError(e.status);
        }
      });
    return () => {
      active = false;
    };
  }, [refresh, mode]);

  function edited() {
    requestKey.current = null;
    setSaved(false);
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!data || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    setSaved(false);
    requestKey.current ||= crypto.randomUUID();
    try {
      await operationCall("stripe-billing-save", {
        key: requestKey.current,
        mode,
        expected_version: data.version,
        password,
        reason,
        command: clear
          ? { action: "clear" }
          : {
              action: "save",
              key_id: keyId,
              ...(secret.trim() ? { secret: secret.trim() } : {}),
              ...(webhook.trim() ? { webhook_secret: webhook.trim() } : {}),
            },
      });
      setSecret("");
      setWebhook("");
      setPassword("");
      setReason("");
      setClear(false);
      setSaved(true);
      setData(null);
      setRefresh((n) => n + 1);
    } catch (e) {
      const status = e instanceof OperationError ? e.status : 503;
      setError(status);
      if ([401, 403].includes(status)) {
        setSecret("");
        setWebhook("");
        setPassword("");
        setData(null);
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  const reload = () => {
    setData(null);
    setError(null);
    setSaved(false);
    setSecret("");
    setWebhook("");
    setPassword("");
    setClear(false);
    setRefresh((n) => n + 1);
  };

  return (
    <main
      className={styles.page}
      id="main"
      dir={ar ? "rtl" : "ltr"}
      lang={locale}
    >
      <div className={styles.actions}>
        <a href="/staff">{t("Staff workspace", "مساحة الموظفين")}</a>
        <button type="button" onClick={() => setLocale(ar ? "en" : "ar")}>
          {t("العربية", "English")}
        </button>
      </div>
      <h1>{t("Stripe billing settings", "إعدادات فوترة Stripe")}</h1>
      <p>
        <a href="/subscriptions">
          {t(
            "Manage subscriptions, plans and offers",
            "إدارة الاشتراكات والباقات والعروض",
          )}
        </a>
      </p>
      <label>
        {t("Environment", "البيئة")}{" "}
        <select
          value={mode}
          disabled={busy}
          onChange={(e) => {
            setMode(e.target.value as "sandbox" | "live");
            reload();
          }}
        >
          <option value="sandbox">Sandbox / تجريبي</option>
          <option value="live">Live / مباشر</option>
        </select>
      </label>
      <p>
        {t(
          "Configure Stripe credentials for Trayza subscriptions. Only platform administrators with verified MFA can manage these settings.",
          "إعداد بيانات Stripe لاشتراكات Trayza. يمكن لمسؤولي المنصة الذين أكملوا التحقق المتعدد فقط إدارة هذه الإعدادات.",
        )}
      </p>
      <p>
        {t(
          "Saving credentials does not start subscriptions or charge customers. Restaurant order payments are configured separately.",
          "حفظ بيانات الاتصال لا ينشئ اشتراكات أو يخصم مبالغ من العملاء. تُضبط مدفوعات طلبات المطاعم بشكل منفصل.",
        )}
      </p>
      {error && (
        <div role="alert" className={styles.error}>
          <p>
            {[401, 403].includes(error)
              ? t(
                  "Sign in as a platform administrator, verify MFA, and use your current password.",
                  "سجّل الدخول كمسؤول منصة وأكمل التحقق المتعدد واستخدم كلمة مرورك الحالية.",
                )
              : error === 409
                ? t(
                    clear
                      ? "Credentials cannot be removed while subscriptions are in use. Rotate the key instead, or reload to check for changes."
                      : "Settings changed. Reload the latest settings before saving again.",
                    clear
                      ? "لا يمكن إزالة بيانات الاتصال أثناء وجود اشتراكات. استبدل المفتاح أو أعد التحميل للتحقق من التغييرات."
                      : "تغيرت الإعدادات. أعد تحميل أحدث الإعدادات قبل الحفظ مجدداً.",
                  )
                : error === 400
                  ? t(
                      "Check the key format for the selected environment and required fields. Changing the key ID also requires its replacement secret.",
                      "تحقق من صيغة المفتاح للبيئة المختارة والحقول المطلوبة. تغيير معرّف المفتاح يتطلب إدخال المفتاح السري البديل أيضاً.",
                    )
                  : t(
                      "We could not confirm the request. Retry, or reload to check the saved status.",
                      "تعذر تأكيد الطلب. حاول مجدداً أو أعد التحميل للتحقق من حالة الحفظ.",
                    )}
          </p>
          <a href="/staff">{t("Sign in", "تسجيل الدخول")}</a>
        </div>
      )}
      {saved && (
        <p role="status">
          {t(
            "Settings saved. Secret fields have been cleared from this form.",
            "تم حفظ الإعدادات وإفراغ الحقول السرية من هذا النموذج.",
          )}
        </p>
      )}
      <button type="button" disabled={busy} onClick={reload}>
        {t("Reload settings", "إعادة تحميل الإعدادات")}
      </button>
      {!data && !error && <p role="status">{t("Loading…", "جارٍ التحميل…")}</p>}
      {data && (
        <section
          className={styles.panel}
          aria-label={t("Sandbox configuration", "إعدادات البيئة التجريبية")}
        >
          <h2>
            {mode === "sandbox"
              ? t("Sandbox", "البيئة التجريبية")
              : t("Live", "البيئة المباشرة")}
          </h2>
          <dl className={styles.status}>
            <div>
              <dt>{t("API secret", "مفتاح API السري")}</dt>
              <dd>
                {data.secret_configured
                  ? t("•••••••• · Saved", "•••••••• · محفوظ")
                  : t("Not configured", "غير مُعدّ")}
              </dd>
            </div>
            <div>
              <dt>{t("Webhook signing secret", "سر توقيع Webhook")}</dt>
              <dd>
                {data.webhook_configured
                  ? t("•••••••• · Saved", "•••••••• · محفوظ")
                  : t("Not configured", "غير مُعدّ")}
              </dd>
            </div>
          </dl>
          <p>
            {t(
              "Saved credentials have not been verified with Stripe. Blank secret fields keep the existing values.",
              "لم يتم التحقق من البيانات المحفوظة لدى Stripe. ترك الحقول السرية فارغة يحتفظ بالقيم الحالية.",
            )}
          </p>
          {!data.storage_ready && (
            <p role="alert" className={styles.error}>
              {t(
                "Encrypted storage is unavailable. Ask the server administrator to configure the payment encryption key.",
                "التخزين المشفر غير متاح. اطلب من مسؤول الخادم إعداد مفتاح تشفير المدفوعات.",
              )}
            </p>
          )}
          <form className={styles.form} onSubmit={submit} autoComplete="off">
            <fieldset disabled={busy || error === 409}>
              {!clear && (
                <>
                  <label>
                    {t("Key ID (optional)", "معرّف المفتاح (اختياري)")}
                    <input
                      dir="ltr"
                      value={keyId}
                      onChange={(e) => {
                        edited();
                        setKeyId(e.target.value);
                      }}
                      pattern="mk_[A-Za-z0-9]+"
                      maxLength={100}
                      placeholder="mk_…"
                      aria-describedby="stripe-key-id-help"
                    />
                  </label>
                  <small id="stripe-key-id-help">
                    {t(
                      "An optional reference from Stripe. Authentication uses the secret key below.",
                      "مرجع اختياري من Stripe. يُستخدم المفتاح السري أدناه للمصادقة.",
                    )}
                  </small>
                  <label>
                    {mode === "sandbox"
                      ? t("Sandbox secret key", "المفتاح السري التجريبي")
                      : t("Live secret key", "المفتاح السري المباشر")}
                    <input
                      type="password"
                      dir="ltr"
                      autoComplete="new-password"
                      spellCheck={false}
                      value={secret}
                      onChange={(e) => {
                        edited();
                        setSecret(e.target.value);
                      }}
                      required={
                        !data.secret_configured || keyId !== data.key_id
                      }
                      pattern={`(sk|rk)_${mode === "live" ? "live" : "test"}_[A-Za-z0-9]{16,}`}
                      maxLength={512}
                      placeholder={
                        mode === "live"
                          ? "sk_live_… / rk_live_…"
                          : "sk_test_… / rk_test_…"
                      }
                      aria-describedby="stripe-api-secret-help"
                    />
                  </label>
                  <small id="stripe-api-secret-help">
                    {t(
                      mode === "sandbox"
                        ? "Use a sandbox secret or restricted key. Live keys are not accepted."
                        : "Use a live secret or restricted key. Sandbox keys are not accepted.",
                      mode === "sandbox"
                        ? "استخدم مفتاحاً سرياً أو مقيداً للبيئة التجريبية. مفاتيح الوضع المباشر غير مقبولة."
                        : "استخدم مفتاحاً سرياً أو مقيداً للوضع المباشر. المفاتيح التجريبية غير مقبولة.",
                    )}
                  </small>
                  <label>
                    {t(
                      "Webhook signing secret (optional)",
                      "سر توقيع Webhook (اختياري)",
                    )}
                    <input
                      type="password"
                      dir="ltr"
                      autoComplete="new-password"
                      spellCheck={false}
                      value={webhook}
                      onChange={(e) => {
                        edited();
                        setWebhook(e.target.value);
                      }}
                      pattern="whsec_[A-Za-z0-9]{16,}"
                      maxLength={512}
                      placeholder="whsec_…"
                      aria-describedby="stripe-webhook-help"
                    />
                  </label>
                  <small id="stripe-webhook-help">
                    {t(
                      "You can add this when the subscription webhook is set up.",
                      "يمكنك إضافته عند إعداد Webhook للاشتراكات.",
                    )}
                  </small>
                </>
              )}
              {clear && (
                <p>
                  {t(
                    "Remove the saved API and webhook secrets from Trayza? This does not revoke the keys in Stripe.",
                    "هل تريد إزالة مفتاح API وسر Webhook المحفوظين من Trayza؟ هذا لا يلغي المفاتيح في Stripe.",
                  )}
                </p>
              )}
              <label>
                {t("Reason for change", "سبب التغيير")}
                <textarea
                  required
                  minLength={3}
                  maxLength={500}
                  value={reason}
                  onChange={(e) => {
                    edited();
                    setReason(e.target.value);
                  }}
                />
              </label>
              <label>
                {t("Your current password", "كلمة مرورك الحالية")}
                <input
                  type="password"
                  required
                  maxLength={1024}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
              <div className={styles.actions}>
                <button
                  type="submit"
                  disabled={busy || (!clear && !data.storage_ready)}
                >
                  {busy
                    ? t("Saving…", "جارٍ الحفظ…")
                    : clear
                      ? t("Confirm removal", "تأكيد الإزالة")
                      : mode === "sandbox"
                        ? t("Save sandbox settings", "حفظ الإعدادات التجريبية")
                        : t("Save live settings", "حفظ الإعدادات المباشرة")}
                </button>
                {(data.secret_configured || data.webhook_configured) && (
                  <button
                    type="button"
                    onClick={() => {
                      edited();
                      setClear((v) => !v);
                      setPassword("");
                      setSecret("");
                      setWebhook("");
                    }}
                  >
                    {clear
                      ? t("Cancel removal", "إلغاء الإزالة")
                      : t(
                          "Remove saved credentials",
                          "إزالة البيانات المحفوظة",
                        )}
                  </button>
                )}
              </div>
            </fieldset>
          </form>
        </section>
      )}
    </main>
  );
}
