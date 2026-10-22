export default async function Policies({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string; configuration_id?: string; payment?: string }>;
}) {
  const params = await searchParams,
    scope = new URLSearchParams(params.configuration_id ? { configuration_id: params.configuration_id } : {}),
    ar = params.lang === "ar",
    t = (en: string, arabic: string) => (ar ? arabic : en);
  let policy: any = null;
  try {
    const base =
      process.env.HALL_API_URL ||
      (process.env.NODE_ENV !== "production" ? "http://127.0.0.1:29100" : "");
    if (base && params.payment !== "cashier") {
      const r = await fetch(`${base}/hall/public/policies?${scope}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });
      if (r.ok) policy = (await r.json()).policy;
    }
  } catch {}
  if (policy)
    return (
      <main
        id="main"
        tabIndex={-1}
        className="policies"
        lang={ar ? "ar" : "en"}
        dir={ar ? "rtl" : "ltr"}
      >
        <a href="/">{policy.venue}</a>
        <a href={`/policies?${scope}&lang=${ar ? "en" : "ar"}`}>
          {ar ? "English" : "العربية"}
        </a>
        <h1>{t("Ordering information", "معلومات الطلب")}</h1>
        {policy.demo && (
          <p className="ui-banner">
            {t(
              "Training mode · no live payment",
              "وضع التدريب · لا يوجد دفع فعلي",
            )}
          </p>
        )}
        <p>
          {policy.merchant}
          <br />
          {policy.address}
        </p>
        <p>
          <a href={`mailto:${policy.support_email}`}>{policy.support_email}</a>
        </p>
        {[
          ["terms", "Terms of ordering", "شروط الطلب"],
          ["refund", "Refund information", "معلومات الاسترداد"],
          ["privacy", "Privacy notice", "إشعار الخصوصية"],
        ].map(([key, en, a]) => (
          <section id={key === "refund" ? "refunds" : key} key={key}>
            <h2>{t(en, a)}</h2>
            <p style={{ whiteSpace: "pre-wrap" }}>
              {policy[`${key}_${ar ? "ar" : "en"}`]}
            </p>
          </section>
        ))}
        <small>
          {t("Policy version", "نسخة السياسات")}: {policy.version}
        </small>
      </main>
    );
  return (
    <main
      id="main"
      tabIndex={-1}
      className="policies"
      lang={ar ? "ar" : "en"}
      dir={ar ? "rtl" : "ltr"}
    >
      <a href="/" className="wordmark">Trayza</a>
      <h1>{t("Ordering information", "معلومات الطلب")}</h1>
      <p className="ui-banner">
        {t(
          params.payment === "cashier" ? "Pay at the restaurant cashier. Online payment is unavailable for this order." : "Choose a restaurant and open the policies from your basket to see its merchant details and current ordering terms.",
          params.payment === "cashier" ? "ادفع عند كاشير المطعم. الدفع عبر الإنترنت غير متاح لهذا الطلب." : "اختر مطعماً وافتح السياسات من سلتك للاطلاع على بيانات التاجر وشروط الطلب الحالية.",
        )}
      </p>
      <section id="terms">
        <h2>{t("Terms of ordering", "شروط الطلب")}</h2>
        <p>
          {t(
            params.payment === "cashier" ? "Review your table or pickup details, options and total before placing your order. Placing the order sends it straight to the kitchen. Pay the full amount at the cashier; payment is recorded when staff confirm receipt. Contact the restaurant promptly if you need to change or cancel your order." : "Each order is from one restaurant, which prepares your food and receives your payment. Review table or pickup details, options and the final total before paying. Saving a basket does not place an order.",
            params.payment === "cashier" ? "راجع تفاصيل الطاولة أو الاستلام والخيارات والإجمالي قبل تأكيد طلبك. يُرسل الطلب مباشرةً إلى المطبخ. ادفع المبلغ كاملاً عند الكاشير؛ يُسجل الدفع بعد تأكيد الموظف استلامه. تواصل مع المطعم فوراً لتغيير طلبك أو إلغائه." : "كل طلب من مطعم واحد يحضّر طعامك ويتلقى دفعتك. راجع تفاصيل الطاولة أو الاستلام والخيارات والإجمالي قبل الدفع. حفظ السلة لا يرسل طلباً.",
          )}
        </p>
      </section>
      <section id="refunds">
        <h2>{t("Refund information", "معلومات الاسترداد")}</h2>
        <p>
          {t(
            "Speak to venue staff about a missing, rejected or incorrect item. The venue will review cancellation and refund requests for the affected kitchen or item. For payments at the cashier, ask the restaurant to arrange any refund directly. Online refunds are confirmed only after the payment provider reports success.",
            "تحدث مع موظفي القاعة بشأن منتج مفقود أو مرفوض أو غير صحيح. تراجع القاعة طلبات الإلغاء والاسترداد الخاصة بالمطعم أو المنتج المعني. للمدفوعات عند الكاشير، اطلب الاسترداد مباشرةً من المطعم. يتأكد الاسترداد الإلكتروني فقط بعد تأكيد مزود الدفع نجاحه.",
          )}
        </p>
      </section>
      <section id="privacy">
        <h2>{t("Privacy notice", "إشعار الخصوصية")}</h2>
        <p>
          {t(
            "Guest ordering does not require an account. A secure browser cookie links you to your basket for up to 24 hours. Contact details are optional and kept out of the offline basket copy. A menu and basket copy may be saved in this browser for connection recovery. Payment details will be entered with the hosted payment provider, not on this server. The venue must publish its data controller, processors, retention periods and support contact before launch.",
            "لا يتطلب الطلب حساباً. يربط ملف تعريف ارتباط آمن متصفحك بسلتك لمدة تصل إلى ٢٤ ساعة. بيانات الاتصال اختيارية ولا تُحفظ في نسخة السلة دون اتصال. قد تُحفظ نسخة من القائمة والسلة في المتصفح لاستعادتها عند انقطاع الاتصال. تُدخل بيانات الدفع لدى مزود الدفع المستضاف وليس على هذا الخادم. يجب أن تنشر القاعة جهة التحكم بالبيانات والمعالجين ومدد الاحتفاظ وبيانات الدعم قبل الإطلاق.",
          )}
        </p>
      </section>
    </main>
  );
}
