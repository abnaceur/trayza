"use client";
import { useState } from "react";
import { Button, Field, Money } from "@hall/ui";
import type {
  GuestCartView,
  CartInputLine,
  FulfillmentMode,
} from "../lib/guest-client";
import { guestError } from "../lib/guest-client";
export default function GuestBasket({
  view,
  ar,
  busy,
  error,
  onChange,
  onEdit,
  onPrepare,
}: {
  view: GuestCartView;
  ar: boolean;
  busy: boolean;
  error: string;
  onChange: (items: CartInputLine[], mode: FulfillmentMode) => Promise<void>;
  onEdit: (line: CartInputLine) => void;
  onPrepare: (
    contact: { name: string; phone: string; email: string },
    accepted: boolean,
  ) => Promise<void>;
}) {
  const t = (en: string, arabic: string) => (ar ? arabic : en),
    cart = view.cart,
    q = cart.quote,
    policyUrl = `/policies?${new URLSearchParams({ lang: ar ? "ar" : "en", ...(q.payment_method === "cashier" ? { payment: "cashier" } : {}), ...(q.payment_configuration_id ? { configuration_id: q.payment_configuration_id } : {}) })}`;
  const [review, setReview] = useState(false),
    [name, setName] = useState(cart.contact.name),
    [phone, setPhone] = useState(cart.contact.phone),
    [email, setEmail] = useState(cart.contact.email),
    [terms, setTerms] = useState(cart.prepared);
  if (!cart.items.length)
    return (
      <div className="ui-empty">
        <h3>{t("What are you craving?", "ماذا تشتهي؟")}</h3>
        <p>
          {t(
            "Choose a restaurant and add your favourites. Each restaurant has its own checkout.",
            "اختر مطعماً وأضف أطباقك المفضلة. لكل مطعم طلب ودفع مستقلان.",
          )}
        </p>
      </div>
    );
  return (
    <div className="guest-basket">
      {error && (
        <p role="alert" className="ui-banner">
          {error}
        </p>
      )}
      {q.changed && (
        <p role="status" className="ui-banner">
          {t(
            "The menu changed since your last visit. Review current prices and availability below.",
            "تغيرت القائمة منذ زيارتك الأخيرة. راجع الأسعار والتوفر الحاليين أدناه.",
          )}
        </p>
      )}
      {q.vendors.map((v) => (
        <section className="basket-vendor" key={v.id}>
          <header>
            <h3>{ar ? v.name_ar : v.name}</h3>
            <span>{t(`${v.prep_minutes} min`, `${v.prep_minutes} دقيقة`)}</span>
          </header>
          {q.lines
            .filter((l) => l.vendor_id === v.id)
            .map((line) => (
              <div className="basket-line" key={line.line_id}>
                <div>
                  <h4>
                    {line.quantity} × {ar ? line.name_ar : line.name}
                  </h4>
                  <p>
                    {line.modifiers
                      .map((m) => (ar ? m.name_ar : m.name))
                      .join(ar ? "، " : ", ")}
                  </p>
                  {line.notes && (
                    <p>
                      {t("Note:", "ملاحظة:")} {line.notes}
                    </p>
                  )}
                  {line.issues.map((issue) => (
                    <p key={issue} className="basket-issue">
                      {guestError(issue, ar)}
                    </p>
                  ))}
                  <div className="ops-actions">
                    <Button
                      variant="ghost"
                      disabled={busy || line.issues.length > 0}
                      onClick={() =>
                        onEdit(
                          cart.items.find((i) => i.line_id === line.line_id)!,
                        )
                      }
                    >
                      {t("Edit", "تعديل")}
                    </Button>
                    <Button
                      variant="ghost"
                      disabled={busy}
                      onClick={() =>
                        void onChange(
                          cart.items.filter((i) => i.line_id !== line.line_id),
                          cart.fulfillment,
                        )
                      }
                    >
                      {t("Remove", "إزالة")}
                    </Button>
                  </div>
                </div>
                <Money amount={line.total_fils} locale={ar ? "ar" : "en"} />
              </div>
            ))}
        </section>
      ))}
      {q.lines
        .filter((l) => !l.vendor_id)
        .map((l) => (
          <div className="basket-line" key={l.line_id}>
            <span>{ar ? l.name_ar : l.name}</span>
            <Button
              variant="ghost"
              onClick={() =>
                void onChange(
                  cart.items.filter((i) => i.line_id !== l.line_id),
                  cart.fulfillment,
                )
              }
            >
              {t("Remove unavailable item", "إزالة المنتج غير المتاح")}
            </Button>
          </div>
        ))}
      <fieldset className="guest-modifiers">
        <legend>
          {t("How would you like your order?", "كيف تفضل استلام طلبك؟")}
        </legend>
        {(["table_delivery", "pickup"] as const).map((mode) => (
          <label className="guest-option" key={mode}>
            <input
              type="radio"
              name="fulfillment"
              checked={cart.fulfillment === mode}
              disabled={busy || !q.fulfillment_options.includes(mode)}
              onChange={() => void onChange(cart.items, mode)}
            />
            <span>
              {mode === "table_delivery"
                ? t(
                    `Bring it to ${view.table.label}`,
                    `التوصيل إلى ${view.table.label_ar}`,
                  )
                : t("I’ll collect from the restaurant", "سأستلم من المطعم")}
            </span>
          </label>
        ))}
      </fieldset>
      {q.eta_difference && (
        <p className="ui-banner">
          {t(
            "Your kitchens have different preparation times. Each part of your order may be ready separately.",
            "تختلف أوقات التحضير بين المطاعم. قد يجهز كل جزء من طلبك على حدة.",
          )}
        </p>
      )}
      {q.issues.map((issue) => (
        <p className="basket-issue" key={issue}>
          {guestError(issue, ar)}
        </p>
      ))}
      <dl className="ui-breakdown">
        <div>
          <dt>{t("Subtotal before VAT", "المجموع قبل الضريبة")}</dt>
          <dd>
            <Money amount={q.subtotal_fils} locale={ar ? "ar" : "en"} />
          </dd>
        </div>
        <div>
          <dt>{t("VAT", "ضريبة القيمة المضافة")}</dt>
          <dd>
            <Money amount={q.vat_fils} locale={ar ? "ar" : "en"} />
          </dd>
        </div>
        <div>
          <dt>{t("Service fee (including its VAT)", "رسوم الخدمة (شاملة ضريبتها)")}</dt>
          <dd>
            <Money amount={q.service_fee_fils} locale={ar ? "ar" : "en"} />
          </dd>
        </div>
        <div className="total">
          <dt>{t("Total", "الإجمالي")}</dt>
          <dd>
            <Money amount={q.total_fils} locale={ar ? "ar" : "en"} />
          </dd>
        </div>
      </dl>
      {!review ? (
        <Button disabled={busy || !q.valid} onClick={() => setReview(true)}>
          {t("Review checkout", "مراجعة إتمام الطلب")}
        </Button>
      ) : (
        <form
          className="ops-form checkout-contact"
          onSubmit={(e) => {
            e.preventDefault();
            void onPrepare({ name, phone, email }, terms);
          }}
        >
          <h3>{t("Your order details", "تفاصيل طلبك")}</h3>
          {q.payment_method === "cashier" && <p className="cashier-notice">{t("Pay at the cashier. Your order goes straight to the kitchen when you place it. No online payment is required.", "ادفع عند الكاشير. يُرسل طلبك مباشرةً إلى المطبخ عند تأكيده. لا يلزم الدفع عبر الإنترنت.")}</p>}
          <p>
            {t(
              "No account needed. Contact details are optional.",
              "لا تحتاج إلى حساب. بيانات الاتصال اختيارية.",
            )}
          </p>
          <Field label={t("Name (optional)", "الاسم (اختياري)")}>
            <input
              autoComplete="given-name"
              value={name}
              maxLength={100}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field
            label={t("Mobile number (optional)", "رقم الهاتف (اختياري)")}
            hint={t(
              "Include country code, for example +971…",
              "أضف رمز الدولة، مثل ‎+971…",
            )}
          >
            <input
              type="tel"
              autoComplete="tel"
              value={phone}
              pattern="[+][1-9][0-9]{7,14}"
              onChange={(e) => setPhone(e.target.value)}
            />
          </Field>
          <Field
            label={t(
              "Email for receipt (optional)",
              "البريد الإلكتروني للإيصال (اختياري)",
            )}
          >
            <input
              type="email"
              autoComplete="email"
              value={email}
              maxLength={254}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          {q.policy && <details><summary>{t("Merchant policies", "سياسات التاجر")} · {q.policy.merchant}</summary><p>{ar?q.policy.terms_ar:q.policy.terms_en}</p><p>{ar?q.policy.refund_ar:q.policy.refund_en}</p><p>{ar?q.policy.privacy_ar:q.policy.privacy_en}</p><p>{q.policy.support_email} · {q.policy.version}</p></details>}
          <div className="checkout-policies">
            <a
              href={`${policyUrl}#terms`}
              target="_blank"
              rel="noreferrer"
            >
              {t("Terms of ordering", "شروط الطلب")}
            </a>
            <a
              href={`${policyUrl}#refunds`}
              target="_blank"
              rel="noreferrer"
            >
              {t("Refund information", "معلومات الاسترداد")}
            </a>
            <a
              href={`${policyUrl}#privacy`}
              target="_blank"
              rel="noreferrer"
            >
              {t("Privacy notice", "إشعار الخصوصية")}
            </a>
          </div>
          <label className="ops-checkbox">
            <input
              type="checkbox"
              required
              checked={terms}
              onChange={(e) => setTerms(e.target.checked)}
            />
            {t(
              "I have read the terms, refund information and privacy notice.",
              "قرأت شروط الطلب ومعلومات الاسترداد وإشعار الخصوصية.",
            )}
          </label>
          <Button type="submit" disabled={busy || !q.valid || !terms}>
            {q.payment_method === "cashier" ? t("Place order · Pay at cashier", "تأكيد الطلب · الدفع عند الكاشير") : t("Continue to payment", "المتابعة إلى الدفع")}
          </Button>

        </form>
      )}
    </div>
  );
}
