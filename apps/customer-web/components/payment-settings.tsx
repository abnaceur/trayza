"use client";
import { PaginatedList } from "./pagination";
import { nameFor } from "../lib/menu-types";
import { useHallLanguage } from "./use-hall-language";
import { useEffect, useRef, useState } from "react";
import { Button, Card, Field, Badge } from "@hall/ui";
import { staffCall } from "../lib/menu-types";
const textFields: [string, string, string][] = [
  ["merchant_legal_name", "Merchant legal name", "الاسم القانوني للتاجر"],
  ["merchant_address", "Merchant address", "عنوان التاجر"],
  ["merchant_trn", "VAT registration number", "رقم التسجيل الضريبي"],
  ["merchant_support_email", "Support email", "بريد الدعم"],
  ["terms_version", "Policy version", "إصدار السياسات"],
  [
    "provider_approval_reference",
    "Provider approval reference",
    "مرجع موافقة مزود الدفع",
  ],
];
const numbers: [string, string, string, number][] = [
  ["commission_bps", "Default commission (%)", "العمولة الافتراضية (%)", 100],
  [
    "commission_fixed_fils",
    "Fixed commission per vendor order (AED)",
    "العمولة الثابتة لكل طلب مطعم (درهم)",
    100,
  ],
  [
    "service_fee_fils",
    "Venue service fee (AED)",
    "رسوم خدمة القاعة (درهم)",
    100,
  ],
  ["timeout_minutes", "Checkout timeout (minutes)", "مهلة الدفع (دقائق)", 1],
  [
    "statement_hour",
    "Statement hour (Dubai, 0–23)",
    "ساعة الكشف (دبي، ٠–٢٣)",
    1,
  ],
];
export default function PaymentSettings() {
  const [ar, setAr] = useHallLanguage(),
    [venues, setVenues] = useState<any[]>([]),
    [venue, setVenue] = useState(""),
    [vendors, setVendors] = useState<any[]>([]),
    [managedVenues, setManagedVenues] = useState<string[]>([]),
    [policy, setPolicy] = useState<any>(null),
    [data, setData] = useState<any>(null),
    [settings, setSettings] = useState<any>(null),
    [provider, setProvider] = useState("tap"),
    [vendor, setVendor] = useState(""),
    [mode, setMode] = useState("test"),
    [merchant, setMerchant] = useState(""),
    [secret, setSecret] = useState(""),
    [reference, setReference] = useState(""),
    [copy, setCopy] = useState(""),
    [evidence, setEvidence] = useState(""),
    [password, setPassword] = useState(""),
    [reason, setReason] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const pending = useRef<{ hash: string; key: string } | null>(null),
    t = (a: string, b: string) => (ar ? b : a),
    paymentVendor = managedVenues.includes(venue) ? "" : vendor;
  useEffect(() => {
    document.documentElement.lang = ar ? "ar" : "en";
    document.documentElement.dir = ar ? "rtl" : "ltr";
  }, [ar]);
  useEffect(() => {
    void staffCall("access")
      .then((a) => {
        const allowed = a.venues.filter(
          (v: any) =>
            a.platform_verified ||
            a.assignments.some(
              (s: any) => ["venue_admin", "vendor_admin"].includes(s.role) && s.venueId === v.id,
            ),
        );
        setVenues(allowed);
        const managed = allowed.filter((v: any) => a.platform_verified || a.assignments.some((s: any) => s.role === "venue_admin" && s.venueId === v.id)).map((v: any) => v.id);
        setManagedVenues(managed);
        const requested = new URLSearchParams(window.location.search).get("venue_id");
        const selectedVenue = allowed.find((v: { id: string }) => v.id === requested)?.id || allowed[0]?.id || "";
        setVenue(selectedVenue);
        const own = (a.vendors || []).filter((v: any) => (v.venue_id || v.venueId) === selectedVenue);
        const requestedVendor = new URLSearchParams(window.location.search).get("vendor_id");
        setVendor(own.find((v: any) => v.id === requestedVendor)?.id || (managed.includes(selectedVenue) ? "" : own[0]?.id || ""));
        setVendors(a.vendors || []);
      })
      .catch(() => setMessage("access"));
  }, []);
  const load = async () => {
    if (!venue) return;
    const d = await staffCall("payments", { venue_id: venue, ...(!managedVenues.includes(venue) ? {vendor_id: vendor} : {}) });
    setData(d);
    setPolicy(d.policy);
    if (!settings) setSettings(d.defaults);
  };
  useEffect(() => {
    if(!venue || (!managedVenues.includes(venue) && !vendor))return;
    let cancelled = false;
    setMessage("");
    setSettings(null);
    setSecret("");
    setReference("");
    setCopy("");
    void staffCall("payments", { venue_id: venue, ...(!managedVenues.includes(venue) ? {vendor_id: vendor} : {}) })
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setPolicy(d.policy);
        setProvider(d.policy.default_provider);
        setSettings(d.defaults);
      })
      .catch(() => setMessage("access"));
    return () => { cancelled = true; };
  }, [venue, paymentVendor, managedVenues]);
  const change = (k: string, v: any) =>
    setSettings((s: any) => ({ ...s, [k]: v }));
  const command = async (c: any) => {
    if (!password || reason.trim().length < 3) {
      setMessage("reason");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const body = { venue_id: venue, reason, command: c },
        hash = JSON.stringify(body);
      if (pending.current?.hash !== hash)
        pending.current = { hash, key: crypto.randomUUID() };
      const r = await staffCall("payments-save", {
        ...body,
        password,
        key: pending.current.key,
      });
      pending.current = null;
      setSecret("");
      setPassword("");
      setMessage(r.validation?.valid === false ? "validation" : "saved");
      await load();
    } catch (e) {
      setMessage((e as Error).message === "409" ? "requirements" : "failed");
    } finally {
      setBusy(false);
    }
  };
  return (
    <main
      id="main"
      tabIndex={-1}
      className="ops-workspace"
      dir={ar ? "rtl" : "ltr"}
    >
      <header className="ops-header">
        <a href="/staff" className="wordmark">
          Trayza<span>{t("Payment settings", "إعدادات الدفع")}</span>
        </a>
        <Button variant="ghost" onClick={() => setAr(!ar)}>
          {ar ? "English" : "العربية"}
        </Button>
      </header>
      <div className="ops-content">
        <h1>{t("Payments, on your terms.", "الدفع وفق إعداداتك.")}</h1>
        <p>
          {t(
            "Each checkout belongs to one restaurant. Configure its approved merchant account, validate the connection, then activate it. Platform fees are billed separately.",
            "كل عملية دفع تخص مطعماً واحداً. اضبط حساب التاجر المعتمد وتحقق من الاتصال ثم فعّله. تُفوتر رسوم المنصة بشكل منفصل.",
          )}
        </p>
        <Field label={t("Venue", "القاعة")}>
          <select value={venue} onChange={(e) => {setVenue(e.target.value); setVendor(managedVenues.includes(e.target.value) ? "" : vendors.find(v => (v.venue_id || v.venueId) === e.target.value)?.id || "");}}>
            {venues.map((v) => (
              <option key={v.id} value={v.id}>
                {nameFor(v, ar)}
              </option>
            ))}
          </select>
        </Field>
        {message && (
          <p
            role={message === "saved" ? "status" : "alert"}
            className="ui-banner"
          >
            {message === "saved"
              ? t("Configuration updated.", "تم تحديث الإعدادات.")
              : message === "reason"
                ? t(
                    "Enter your password and a reason for this change.",
                    "أدخل كلمة المرور وسبب التغيير.",
                  )
                : message === "requirements"
                  ? t(
                      "Activation requirements are incomplete, or the configuration changed. Review the checks and refresh.",
                      "متطلبات التفعيل غير مكتملة أو تغيرت الإعدادات. راجع الفحوصات وحدّث الصفحة.",
                    )
                  : message === "validation"
                    ? t(
                        "Provider connection could not be verified. Check merchant credentials and mode.",
                        "تعذر التحقق من الاتصال. راجع بيانات التاجر ووضع الدفع.",
                      )
                    : t(
                        "Unable to complete this action. Check your access and configuration, then retry.",
                        "تعذر إكمال الإجراء. راجع الصلاحيات والإعدادات ثم أعد المحاولة.",
                      )}
          </p>
        )}
        <Card>
          <h2>{t("Authorize a change", "تأكيد التغيير")}</h2>
          <div className="ops-form">
            <Field label={t("Your current password", "كلمة المرور الحالية")}>
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
            <Field label={t("Reason", "السبب")}>
              <input
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </Field>
          </div>
        </Card>
        {data?.can_activate && policy && <Card>
          <h2>{t("Mall payment policy", "سياسة الدفع في القاعة")}</h2>
          <p>{t("Provider availability is separate from approval to collect live payments. Ziina remains unavailable until its connection lifecycle is completed.", "إتاحة المزود مستقلة عن الموافقة على التحصيل الفعلي. تبقى زيينة غير متاحة حتى اكتمال ربط الحسابات.")}</p>
          {["tap", "ziina"].map(p => <label key={p} className="ops-checkbox"><input type="checkbox" checked={policy.allowed_providers.includes(p)} onChange={e => setPolicy({...policy, allowed_providers: e.target.checked ? [...policy.allowed_providers,p] : policy.allowed_providers.filter((x: string) => x !== p)})}/>{p === "tap" ? "Tap" : "Ziina"}</label>)}
          <Field label={t("Default provider", "المزود الافتراضي")}><select value={policy.default_provider} onChange={e => setPolicy({...policy, default_provider: e.target.value})}>{policy.allowed_providers.map((p: string) => <option key={p} value={p}>{p}</option>)}</select></Field>
          <label className="ops-checkbox"><input type="checkbox" checked={policy.vendor_setup_enabled} onChange={e => setPolicy({...policy, vendor_setup_enabled:e.target.checked})}/>{t("Allow restaurant owners to set up their accounts (admin activates)", "السماح لأصحاب المطاعم بإعداد حساباتهم (التفعيل بواسطة المدير)")}</label>
          <Button disabled={busy || !policy.allowed_providers.includes(policy.default_provider)} onClick={() => void command({action:"policy",expected_version:policy.version,allowed_providers:policy.allowed_providers,default_provider:policy.default_provider,vendor_setup_enabled:policy.vendor_setup_enabled})}>{t("Save mall policy", "حفظ سياسة القاعة")}</Button>
        </Card>}
        {data && !data.can_activate && <p className="ui-banner">{data.policy.vendor_setup_enabled ? t("Save and validate your restaurant account, then ask the mall admin to review and activate it. Existing payments and refunds retain their original account.", "احفظ حساب مطعمك وتحقق منه ثم اطلب من مدير القاعة مراجعته وتفعيله. تحتفظ المدفوعات والاستردادات السابقة بحسابها الأصلي.") : t("Payment setup is disabled by your mall admin. Contact them to enable it.", "أوقف مدير القاعة إعداد الدفع. تواصل معه لتفعيله.")}</p>}
        {settings && (data.can_activate || data.policy.vendor_setup_enabled) && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void command({
                action: "save",
                expected_version: data.latest_version,
                provider,
                vendor_id: vendor || null,
                mode,
                merchant_id: merchant,
                settings: vendor ? { ...settings, merchant_of_record: "restaurant", settlement_mode: "restaurant", commission_bps: 0, commission_fixed_fils: 0, service_fee_fils: 0, vendor_overrides: {}, provider_fee_treatment: "proportional_vendor" } : settings,
                ...(evidence ? { sandbox_evidence_from: evidence } : {}),
                ...(secret
                  ? { secret }
                  : reference
                    ? { secret_reference: reference }
                    : copy
                      ? { copy_secret_from: copy }
                      : {}),
              });
            }}
          >
            <Card>
              <h2>
                {t("Create a configuration version", "إنشاء إصدار إعدادات")}
              </h2>
              <div className="ops-form">
                <Field label={t("Restaurant receiving payment", "المطعم المستلم للدفع")}>
                  <select required={provider !== "mock"} value={vendor} onChange={(e) => { setVendor(e.target.value); change("invoice_mode", "receipt"); setCopy(""); setEvidence(""); setSecret(""); setReference(""); setMerchant(""); }}>
                    {data.can_activate && <option value="">{t("Select restaurant (hall scope is training only)", "اختر المطعم (نطاق القاعة للتدريب فقط)")}</option>}
                    {vendors.filter((v: any) => (v.venue_id || v.venueId) === venue).map((v: any) => <option key={v.id} value={v.id}>{nameFor(v, ar)}</option>)}
                  </select>
                </Field>
                <Field label={t("Provider", "مزود الدفع")}>
                  <select
                    value={provider}
                    onChange={(e) => {
                      setProvider(e.target.value);
                      setSecret("");
                      setReference("");
                      setCopy("");
                      setMode("test");
                    }}
                  >
                    {data.policy.allowed_providers.includes("tap") && <option value="tap">Tap</option>}
                    <option value="ziina" disabled>{t("Ziina — onboarding integration pending", "زيينة — ربط الحسابات قيد التطوير")}</option>
                    {data.mock_available && (
                      <option value="mock">
                        {t("Training provider", "مزود تدريبي")}
                      </option>
                    )}
                  </select>
                </Field>
                <Field label={t("Mode", "الوضع")}>
                  <select
                    value={mode}
                    onChange={(e) => {
                      setMode(e.target.value);
                      setCopy("");
                      setSecret("");
                    }}
                  >
                    <option value="test">{t("Test", "اختبار")}</option>
                    {provider === "tap" && (
                      <option value="live">{t("Live", "فعلي")}</option>
                    )}
                  </select>
                </Field>
                {provider === "tap" && (
                  <>
                    <Field
                      label={t("Merchant account ID", "معرّف حساب التاجر")}
                    >
                      <input
                        value={merchant}
                        onChange={(e) => setMerchant(e.target.value)}
                        required
                      />
                    </Field>
                    <Field
                      label={t("New secret key", "مفتاح سري جديد")}
                      hint={t(
                        "Encrypted when saved. It is never displayed again.",
                        "يُشفّر عند الحفظ ولا يُعرض مجدداً.",
                      )}
                    >
                      <input
                        type="password"
                        autoComplete="new-password"
                        value={secret}
                        onChange={(e) => {
                          setSecret(e.target.value);
                          setCopy("");
                          setReference("");
                        }}
                      />
                    </Field>
                    <Field
                      label={t(
                        "Or deployment secret reference",
                        "أو مرجع السر في بيئة التشغيل",
                      )}
                    >
                      <input
                        placeholder="HALL_TAP_SECRET_…"
                        value={reference}
                        onChange={(e) => {
                          setReference(e.target.value);
                          setSecret("");
                          setCopy("");
                        }}
                      />
                    </Field>
                    {mode === "live" && (
                      <Field
                        label={t(
                          "Verified sandbox configuration",
                          "إعدادات الاختبار التي تم التحقق منها",
                        )}
                      >
                        <select
                          value={evidence}
                          onChange={(e) => setEvidence(e.target.value)}
                        >
                          <option value="">
                            {t("Choose sandbox evidence", "اختر سجل الاختبار")}
                          </option>
                          {data.configurations
                            .filter(
                              (c: any) =>
                                c.provider === "tap" && c.mode === "test",
                            )
                            .map((c: any) => (
                              <option key={c.id} value={c.id}>
                                v{c.version}
                              </option>
                            ))}
                        </select>
                      </Field>
                    )}
                    {copy && (
                      <p>
                        {t(
                          "The saved credential will be reused.",
                          "سيُعاد استخدام بيانات الاعتماد المحفوظة.",
                        )}
                      </p>
                    )}
                  </>
                )}
                <Field label={t("Checkout methods", "طرق الدفع")}>
                  <select
                    value={settings.checkout_mode}
                    onChange={(e) => {
                      change("checkout_mode", e.target.value);
                      if (e.target.value === "cards_only")
                        change("methods", ["card"]);
                    }}
                  >
                    <option value="all_merchant_methods">
                      {t(
                        "All merchant-enabled methods",
                        "جميع الطرق المفعّلة للتاجر",
                      )}
                    </option>
                    <option value="cards_only">
                      {t("Cards only", "البطاقات فقط")}
                    </option>
                  </select>
                </Field>
                <p>
                  {t(
                    "Apple Pay and Google Pay depend on provider approval, merchant setup and the guest’s device.",
                    "يعتمد Apple Pay وGoogle Pay على موافقة المزود وإعدادات التاجر وجهاز الضيف.",
                  )}
                </p>
                {numbers.filter(([key]) => !vendor || !["commission_bps", "commission_fixed_fils", "service_fee_fils"].includes(key)).map(([key, en, arabic, div]) => (
                  <Field key={key} label={t(en, arabic)}>
                    <input
                      type="number"
                      min="0"
                      step={div === 100 ? "0.01" : "1"}
                      value={settings[key] / div}
                      onChange={(e) =>
                        change(key, Math.round(Number(e.target.value) * div))
                      }
                    />
                  </Field>
                ))}
                <Field
                  label={t("Provider fee allocation", "توزيع رسوم مزود الدفع")}
                >
                  <select
                    value={settings.provider_fee_treatment}
                    onChange={(e) =>
                      change("provider_fee_treatment", e.target.value)
                    }
                  >
                    <option value="venue">
                      {t(
                        "Venue pays provider fees",
                        "القاعة تتحمل رسوم المزود",
                      )}
                    </option>
                    <option value="proportional_vendor">
                      {t(
                        "Allocate proportionally to vendors",
                        "توزيع تناسبي على المطاعم",
                      )}
                    </option>
                  </select>
                </Field>
                <Field label={t("Customer document", "مستند العميل")}>
                  <select
                    value={settings.invoice_mode || "receipt"}
                    onChange={(e) => change("invoice_mode", e.target.value)}
                  >
                    <option value="receipt">
                      {t("Payment receipt", "إيصال دفع")}
                    </option>
                    <option value={vendor ? "restaurant_simplified_tax_invoice" : "venue_simplified_tax_invoice"}>
                      {t(
                        vendor ? "Restaurant simplified tax invoice" : "Venue simplified tax invoice",
                        vendor ? "فاتورة ضريبية مبسطة باسم المطعم" : "فاتورة ضريبية مبسطة باسم القاعة",
                      )}
                    </option>
                  </select>
                </Field>
                <label className="ops-checkbox">
                  <input
                    type="checkbox"
                    checked={settings.invoice_model_approved || false}
                    disabled={!data.can_activate}
                    onChange={(e) =>
                      change("invoice_model_approved", e.target.checked)
                    }
                  />
                  {t(
                    "The venue approved this invoicing model with its tax adviser.",
                    "اعتمدت القاعة نموذج الفوترة مع مستشارها الضريبي.",
                  )}
                </label>
                <p>
                  {t(
                    "Tax invoices require the legal supplier name, address and TRN. Training orders remain receipts. Orders above AED 10,000 require staff review.",
                    "تتطلب الفاتورة الضريبية اسم المورد القانوني وعنوانه ورقم التسجيل. تبقى طلبات التدريب إيصالات. تتطلب الطلبات فوق ١٠٬٠٠٠ درهم مراجعة الموظفين.",
                  )}
                </p>
                <Field label={t("Service fee VAT", "ضريبة رسوم الخدمة")}>
                  <select
                    value={settings.service_fee_vat_bps}
                    onChange={(e) =>
                      change("service_fee_vat_bps", Number(e.target.value))
                    }
                  >
                    <option value={500}>5%</option>
                    <option value={0}>0%</option>
                  </select>
                </Field>
                <label>
                  <input
                    type="checkbox"
                    checked={settings.service_fee_includes_vat}
                    onChange={(e) =>
                      change("service_fee_includes_vat", e.target.checked)
                    }
                  />
                  {t("Service fee includes VAT", "رسوم الخدمة تشمل الضريبة")}
                </label>
                {textFields.map(([key, en, arabic]) => (
                  <Field key={key} label={t(en, arabic)}>
                    <input
                      value={settings[key]}
                      onChange={(e) => change(key, e.target.value)}
                    />
                  </Field>
                ))}
              </div>
              <h3>{t("Vendor commission overrides", "عمولة خاصة لكل مطعم")}</h3>
              {vendors.map((v) => (
                <div key={v.id} className="ops-actions">
                  <span>{nameFor(v, ar)}</span>
                  <label>
                    <input
                      type="checkbox"
                      checked={!!settings.vendor_overrides[v.id]}
                      onChange={(e) => {
                        const overrides = { ...settings.vendor_overrides };
                        if (e.target.checked)
                          overrides[v.id] = {
                            commission_bps: settings.commission_bps,
                            commission_fixed_fils:
                              settings.commission_fixed_fils,
                            destination_id: "",
                          };
                        else delete overrides[v.id];
                        change("vendor_overrides", overrides);
                      }}
                    />
                    {t("Override", "تخصيص")}
                  </label>
                  {settings.vendor_overrides[v.id] && (
                    <>
                      <Field label={t("Commission (%)", "العمولة (%)")}>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          value={
                            settings.vendor_overrides[v.id].commission_bps / 100
                          }
                          onChange={(e) =>
                            change("vendor_overrides", {
                              ...settings.vendor_overrides,
                              [v.id]: {
                                ...settings.vendor_overrides[v.id],
                                commission_bps: Math.round(
                                  Number(e.target.value) * 100,
                                ),
                              },
                            })
                          }
                        />
                      </Field>
                      <Field label={t("Fixed fee (AED)", "رسوم ثابتة (درهم)")}>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={
                            settings.vendor_overrides[v.id]
                              .commission_fixed_fils / 100
                          }
                          onChange={(e) =>
                            change("vendor_overrides", {
                              ...settings.vendor_overrides,
                              [v.id]: {
                                ...settings.vendor_overrides[v.id],
                                commission_fixed_fils: Math.round(
                                  Number(e.target.value) * 100,
                                ),
                              },
                            })
                          }
                        />
                      </Field>
                    </>
                  )}
                </div>
              ))}
              <h3>{t("Guest policies", "سياسات الضيوف")}</h3>
              <div className="ops-form">
                {[
                  ["terms", "Ordering terms", "شروط الطلب"],
                  ["refund", "Refund policy", "سياسة الاسترداد"],
                  ["privacy", "Privacy notice", "إشعار الخصوصية"],
                ].flatMap(([key, en, arabic]) =>
                  ["en", "ar"].map((lang) => (
                    <Field
                      key={`${key}_${lang}`}
                      label={`${t(en, arabic)} · ${lang === "ar" ? "العربية" : "English"}`}
                    >
                      <textarea
                        dir={lang === "ar" ? "rtl" : "ltr"}
                        lang={lang}
                        rows={4}
                        value={settings[`${key}_${lang}`]}
                        onChange={(e) =>
                          change(`${key}_${lang}`, e.target.value)
                        }
                      />
                    </Field>
                  )),
                )}
              </div>
              {[
                [
                  "merchant_model_approved",
                  "Merchant structure approved",
                  "تم اعتماد هيكل التاجر",
                ],
                [
                  "policies_approved",
                  "Guest policies approved",
                  "تم اعتماد سياسات الضيوف",
                ],
                [
                  "methods_confirmed",
                  "Payment methods approved by provider",
                  "اعتمد المزود طرق الدفع",
                ],
              ].map(([key, en, arabic]) => (
                <label key={key} className="ops-checkbox">
                  <input
                    type="checkbox"
                    checked={settings[key]}
                    disabled={!data.can_activate}
                    onChange={(e) => change(key, e.target.checked)}
                  />
                  {t(en, arabic)}
                </label>
              ))}
              <Button type="submit" disabled={busy}>
                {t("Save new version", "حفظ إصدار جديد")}
              </Button>
            </Card>
          </form>
        )}
        <h2>{t("Configuration history", "سجل الإعدادات")}</h2>
        <PaginatedList items={data?.configurations} ar={ar} resetKey={venue + vendor} render={(c: any) => (
          <Card key={c.id}>
            <h3>
              {c.vendor_id ? nameFor(vendors.find((v: any) => v.id === c.vendor_id) || { name: c.vendor_id }, ar) : t("Hall training / legacy account", "حساب القاعة التدريبي / السابق")} ·{" "}
              {c.provider} · {c.mode} · v{c.version}{" "}
              {c.active && <Badge tone="success">{t("Active", "فعّال")}</Badge>}
            </h3>
            <p>
              {t("Credential", "بيانات الاعتماد")}:{" "}
              {c.secret_fingerprint || t("Not required", "غير مطلوبة")}
            </p>
            <p>
              {t("Connection", "الاتصال")}:{" "}
              {c.checks.connectivity?.valid
                ? t("Verified", "تم التحقق")
                : t("Requires validation", "يتطلب التحقق")}
            </p>
            <p>
              {t(
                "Sandbox capture / refund / signed webhook",
                "تحصيل تجريبي / استرداد / إشعار موقّع",
              )}
              :{" "}
              {[
                c.checks.sandbox_capture_verified,
                c.checks.sandbox_refund_verified,
                c.checks.webhook_verified,
              ]
                .map((v) => (v ? "✓" : "—"))
                .join(" / ")}
            </p>
            <div className="ops-actions">
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  setSettings(data.can_activate ? c.settings : {...c.settings, invoice_model_approved:false, merchant_model_approved:false, policies_approved:false, methods_confirmed:false, split_approved:false});
                  setVendor(c.vendor_id || "");
                  setProvider(c.provider);
                  setMode(c.mode);
                  setMerchant(c.merchant_id);
                  setCopy(c.provider === "tap" ? c.id : "");
                  setSecret("");
                  setReference("");
                }}
              >
                {t("Use as starting point", "استخدام كنقطة بداية")}
              </Button>
              {["validate", ...(c.active ? ["deactivate"] : data.can_activate ? ["activate"] : [])].map(
                (action) => (
                  <Button
                    key={action}
                    variant="secondary"
                    disabled={busy || (!data.can_activate && !data.policy.vendor_setup_enabled)}
                    onClick={() => void command({ action, id: c.id })}
                  >
                    {action === "validate"
                      ? t("Validate connection", "التحقق من الاتصال")
                      : action === "activate"
                        ? t("Activate", "تفعيل")
                        : t("Deactivate", "إيقاف")}
                  </Button>
                ),
              )}
            </div>
          </Card>
        )} />
        <a href="/staff">
          {t("Back to staff access", "العودة إلى حساب الموظف")}
        </a>
      </div>
    </main>
  );
}
