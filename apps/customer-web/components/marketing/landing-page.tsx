"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  Check,
  ChefHat,
  Globe2,
  Menu,
  Minus,
  Plus,
  QrCode,
  Smartphone,
  Store,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { plans as defaultPlans, detailedFeatures } from "./plans";
import styles from "./marketing.module.css";

export default function LandingPage({
  ar,
  demoQr,
}: {
  ar: boolean;
  demoQr: string;
}) {
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const lang = ar ? 1 : 0;
  const [annual, setAnnual] = useState(false);
  type PublicPlan = {
    id: string;
    name: readonly string[];
    description: readonly string[];
    features: readonly (readonly string[])[];
    monthly: number | null;
    annual: number | null;
  };
  const [plans, setPlans] = useState<PublicPlan[]>(
    defaultPlans.map((p) => ({ ...p, monthly: null, annual: null })),
  );
  const [offers, setOffers] = useState<
    {
      id: string;
      title: string;
      title_ar: string;
      code: string;
      kind: "percent" | "amount";
      value: number;
      plan_codes: string[];
      duration: "once" | "repeating" | "forever";
      months: number | null;
      first_purchase: boolean;
    }[]
  >([]);
  const [pricingReady, setPricingReady] = useState(false);
  const [plan, setPlan] = useState<string>("service");
  useEffect(() => {
    let active = true;
    fetch("/api/billing-plans", { cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then((data) => {
        if (!active) return;
        setPlans(
          data.plans.map((p: any) => ({
            id: p.code,
            name: [p.name, p.name_ar],
            description: [p.description, p.description_ar],
            features:
              p.code === "groups"
                ? defaultPlans[2].features
                : [
                    ["One restaurant location", "فرع مطعم واحد"],
                    ...detailedFeatures(p.features),
                  ],
            monthly:
              p.prices.find((x: any) => x.interval === "month")?.amount / 100 ||
              null,
            annual:
              p.prices.find((x: any) => x.interval === "year")?.amount / 100 ||
              null,
          })),
        );
        setPlan((old) =>
          data.plans.some((p: any) => p.code === old)
            ? old
            : data.plans[0]?.code || "service",
        );
        setOffers(data.offers);
        setPricingReady(true);
      })
      .catch(() => {
        if (active) setPricingReady(false);
      });
    return () => {
      active = false;
    };
  }, []);
  const [navOpen, setNavOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<"success" | "error" | "limited" | null>(
    null,
  );
  const requestKey = useRef<string | null>(null);
  const submitting = useRef(false);
  const demo = `/demo${ar ? "?lang=ar" : ""}`;
  function selectPlan(id: string) {
    setPlan(id);
    setResult(null);
    requestKey.current = null;
    document.getElementById("contact")?.scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
    document.getElementById("contact-name")?.focus({ preventScroll: true });
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setSending(true);
    setResult(null);
    const data = new FormData(event.currentTarget);
    requestKey.current ??= crypto.randomUUID();
    try {
      const response = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          key: requestKey.current,
          name: data.get("name"),
          email: data.get("email"),
          restaurant: data.get("restaurant"),
          phone: data.get("phone"),
          locations: Number(data.get("locations")),
          plan,
          billing: annual ? "annual" : "monthly",
          language: ar ? "ar" : "en",
          message: data.get("message"),
          website: data.get("website"),
          consent: data.get("consent") === "on",
        }),
      });
      const body = await response.json();
      setResult(
        response.ok && body.accepted === true
          ? "success"
          : response.status === 429
            ? "limited"
            : "error",
      );
    } catch {
      setResult("error");
    } finally {
      setSending(false);
      submitting.current = false;
    }
  }
  return (
    <div
      className={styles.site}
      lang={ar ? "ar" : "en"}
      dir={ar ? "rtl" : "ltr"}
    >
      <header className={styles.header}>
        <a
          href={ar ? "/?lang=ar" : "/"}
          className={styles.logo}
          aria-label={t("Trayza home", "تريزا الرئيسية")}
        >
          <img src="/brand/trayza-mark.webp" width="42" height="42" alt="" />
          {t("trayza", "تريزا")}
          <span className={styles.logoDot}>.</span>
        </a>
        <nav
          className={`${styles.nav} ${navOpen ? styles.navOpen : ""}`}
          aria-label={t("Main navigation", "التنقل الرئيسي")}
          id="marketing-nav"
        >
          <a href="#product" onClick={() => setNavOpen(false)}>
            {t("The experience", "التجربة")}
          </a>
          <a href="#how-it-works" onClick={() => setNavOpen(false)}>
            {t("How it works", "كيف تعمل")}
          </a>
          <a href="#pricing" onClick={() => setNavOpen(false)}>
            {t("Pricing", "الباقات")}
          </a>
        </nav>
        <div className={styles.navActions}>
          <a
            href={ar ? "/" : "/?lang=ar"}
            className={styles.language}
            lang={ar ? "en" : "ar"}
          >
            <Globe2 size={15} aria-hidden="true" />
            {ar ? "English" : "العربية"}
          </a>
          <a href={`/staff${ar ? "?lang=ar" : ""}`} className={styles.signIn}>
            {t("Sign in", "دخول")}
          </a>
          <a href="#pricing" className={`${styles.button} ${styles.navCta}`}>
            {t("Subscribe", "اشترك")}
            <ArrowUpRight size={16} aria-hidden="true" />
          </a>
          <button
            className={styles.menuToggle}
            aria-expanded={navOpen}
            aria-controls="marketing-nav"
            aria-label={t("Toggle navigation", "إظهار أو إخفاء القائمة")}
            onClick={() => setNavOpen(!navOpen)}
          >
            {navOpen ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        <section className={styles.hero}>
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>
              <span />
              {t("MADE FOR GOOD HOSPITALITY", "صُممت لتجربة ضيافة أفضل")}
            </p>
            <h1>
              {t("Less back and forth.", "خطوات أقل.")}
              <br />
              <em>{t("More hospitality.", "ضيافة أجمل.")}</em>
            </h1>
            <p className={styles.lead}>
              {t(
                "Your menu. Every table. Orders straight to the kitchen. Bring your guests and team together with Trayza.",
                "قائمتك على كل طاولة. والطلبات مباشرة إلى المطبخ. تريزا تربط ضيوفك بفريق العمل.",
              )}
            </p>
            <div className={styles.heroActions}>
              <a href="#pricing" className={styles.button}>
                {t("View plans & subscribe", "الباقات والاشتراك")}
                <ArrowUpRight size={18} aria-hidden="true" />
              </a>
              <a href={demo} className={styles.textLink}>
                <span className={styles.play}>↗</span>
                {t("Try the guest experience", "جرّب تجربة الضيف")}
              </a>
            </div>
            <p className={styles.heroNote}>
              <Check size={15} aria-hidden="true" />
              {t(
                "No app downloads. English & Arabic. Your brand.",
                "بدون تنزيل تطبيق. بالعربية والإنجليزية. بهويتك.",
              )}
            </p>
            <div className={styles.heroFoot}>
              <span>{t("AT HOME IN", "مناسبة لـ")}</span>
              <span>{t("Restaurants", "المطاعم")}</span>
              <span>{t("Cafés", "المقاهي")}</span>
              <span>{t("Food halls", "قاعات الطعام")}</span>
            </div>
          </div>
          <div className={styles.heroVisual}>
            <img
              className={styles.heroPhoto}
              src="/images/trayza-shared-table.webp"
              alt={t(
                "An illustrative spread of dishes on a shared restaurant table",
                "صورة توضيحية لأطباق متنوعة على طاولة مطعم",
              )}
              fetchPriority="high"
            />
            <span className={styles.visualCaption}>
              {t("GOOD FOOD. CONNECTED SERVICE.", "طعام لذيذ. خدمة مترابطة.")}
            </span>
            <div
              className={styles.phone}
              aria-label={t(
                "Illustrative guest menu preview",
                "معاينة توضيحية لقائمة الضيف",
              )}
            >
              <div className={styles.phoneTop}>
                <span>9:41</span>
                <span>••• ▰</span>
              </div>
              <div className={styles.phoneBrand}>
                <Store size={17} />
                <strong>{t("The Courtyard", "ذا كورتيارد")}</strong>
                <span>{ar ? "EN" : "ع"}</span>
              </div>
              <img
                src="/images/trayza-shared-table.webp"
                alt=""
                className={styles.phonePhoto}
              />
              <div className={styles.phoneContent}>
                <span className={styles.tableTag}>
                  {t("Table 08 · Demo menu", "طاولة 08 · قائمة تجريبية")}
                </span>
                <h3>{t("A little of what you love.", "شيء من كل ما تحب.")}</h3>
                <p>{t("Fresh from our kitchen", "طازج من مطبخنا")}</p>
                <div className={styles.dish}>
                  <span>
                    <strong>{t("Signature burger", "برغر مميز")}</strong>
                    <small>{t("AED 38", "38 د.إ")}</small>
                  </span>
                  <span className={styles.dishPlus}>+</span>
                </div>
                <div className={styles.dish}>
                  <span>
                    <strong>
                      {t("Fresh orange juice", "عصير برتقال طازج")}
                    </strong>
                    <small>{t("AED 18", "18 د.إ")}</small>
                  </span>
                  <span className={styles.dishPlus}>+</span>
                </div>
                <a href={demo} className={styles.phoneButton}>
                  {t("Explore the demo", "استكشف التجربة")}
                  <ArrowRight size={15} />
                </a>
              </div>
            </div>
            <div className={styles.orderToast}>
              <span className={styles.toastIcon}>
                <ChefHat size={24} />
              </span>
              <div>
                <strong>
                  {t("Straight to the kitchen", "مباشرة إلى المطبخ")}
                </strong>
                <small>
                  {t("Table 08 · New order", "طاولة 08 · طلب جديد")}
                </small>
              </div>
              <span className={styles.liveDot} />
            </div>
            <a href={demo} className={styles.demoQr}>
              <img
                src={demoQr}
                width="88"
                height="88"
                alt={t("QR code for the guest demo", "رمز QR لتجربة الضيف")}
              />
              <span>{t("Scan to try", "امسح وجرّب")}</span>
            </a>
            <span className={styles.demoCaption}>
              {t("Illustrative product preview", "معاينة توضيحية للمنتج")}
            </span>
          </div>
        </section>
        <section
          className={styles.valueStrip}
          aria-label={t("Trayza benefits", "مزايا تريزا")}
        >
          {[
            [QrCode, "Scan. Browse. Order.", "امسح. تصفّح. اطلب."],
            [Globe2, "Two languages. One welcome.", "لغتان. ترحيب واحد."],
            [
              ChefHat,
              "Connected from table to kitchen.",
              "من الطاولة إلى المطبخ.",
            ],
            [
              Check,
              "0% Trayza order commission.",
              "0٪ عمولة تريزا على الطلبات.",
            ],
          ].map(([Icon, en, arabic]) => {
            const I = Icon as typeof Check;
            return (
              <div key={String(en)}>
                <I size={21} aria-hidden="true" />
                <span>{t(String(en), String(arabic))}</span>
              </div>
            );
          })}
        </section>
        <section id="product" className={styles.product}>
          <div className={styles.sectionHeading}>
            <p className={styles.eyebrow}>
              {t("ONE CONNECTED EXPERIENCE", "تجربة واحدة مترابطة")}
            </p>
            <h2>
              {t("A better flow,", "انسيابية أفضل،")}
              <br />
              <em>{t("from the first scan.", "من أول مسح.")}</em>
            </h2>
            <p>
              {t(
                "Give guests an easy way to order, and your team a clear view of what comes next.",
                "امنح ضيوفك طريقة سهلة للطلب، وفريقك رؤية واضحة للخطوة التالية.",
              )}
            </p>
          </div>
          <div className={styles.featureGrid}>
            <article className={styles.feature}>
              <span className={styles.featureIcon}>
                <Smartphone />
              </span>
              <span className={styles.featureNumber}>
                01 / {t("FOR YOUR GUESTS", "للضيوف")}
              </span>
              <h3>
                {t("Your restaurant, on their phone.", "مطعمك على هواتفهم.")}
              </h3>
              <p>
                {t(
                  "A menu with your colours, photos and personality. Guests browse in English or Arabic, choose their extras and order from their table.",
                  "قائمة بألوانك وصورك وشخصيتك. يتصفح الضيوف بالعربية أو الإنجليزية، ويختارون الإضافات ويطلبون من الطاولة.",
                )}
              </p>
              <a href={demo}>
                {t("Take a seat in the demo", "جرّب قائمة الضيف")}
                <ArrowUpRight size={17} />
              </a>
            </article>
            <article className={styles.feature}>
              <span className={styles.featureIcon}>
                <ChefHat />
              </span>
              <span className={styles.featureNumber}>
                02 / {t("FOR YOUR TEAM", "لفريقك")}
              </span>
              <h3>{t("Every order has a place.", "لكل طلب مكانه.")}</h3>
              <p>
                {t(
                  "Orders reach the kitchen with their table details. Your team follows preparation, runners see what’s ready, and the cashier tracks collection.",
                  "تصل الطلبات إلى المطبخ مع تفاصيل الطاولة. يتابع الفريق التحضير، وترى الصالة الطلبات الجاهزة، ويتابع الكاشير التحصيل.",
                )}
              </p>
              <span className={styles.featureTag}>
                {t("Kitchen → Floor → Cashier", "المطبخ ← الصالة ← الكاشير")}
              </span>
            </article>
            <article className={styles.feature}>
              <span className={styles.featureIcon}>
                <Store />
              </span>
              <span className={styles.featureNumber}>
                03 / {t("FOR YOUR BUSINESS", "لأعمالك")}
              </span>
              <h3>
                {t("Keep your menu in your hands.", "قائمتك تحت سيطرتك.")}
              </h3>
              <p>
                {t(
                  "Update prices and availability, manage your tables and give each team the access they need. One place to keep service organised.",
                  "حدّث الأسعار والتوفر، وأدِر الطاولات، وامنح كل فريق الصلاحيات المناسبة. مكان واحد لتنظيم الخدمة.",
                )}
              </p>
              <a href="#pricing">
                {t("Find your plan", "اختر باقتك")}
                <ArrowUpRight size={17} />
              </a>
            </article>
          </div>
        </section>
        <section id="how-it-works" className={styles.stepsSection}>
          <div>
            <p className={styles.eyebrow}>
              {t("FROM MENU TO FIRST ORDER", "من القائمة إلى أول طلب")}
            </p>
            <h2>
              {t("A small change at the table.", "تغيير بسيط على الطاولة.")}
              <br />
              <em>
                {t("A connected service behind it.", "وخلفه خدمة مترابطة.")}
              </em>
            </h2>
            <p>
              {t(
                "We’ll help you get the details right before your first service.",
                "نساعدك في ضبط التفاصيل قبل بدء الخدمة.",
              )}
            </p>
            <a href="#contact" className={styles.textLink}>
              {t("Let’s set up your restaurant", "لنجهّز مطعمك معاً")}
              <ArrowUpRight size={18} />
            </a>
          </div>
          <ol className={styles.steps}>
            {[
              [
                "Make your menu yours",
                "جهّز قائمتك",
                "Add your dishes, photos and branding. Review both languages with your team.",
                "أضف الأطباق والصور وهوية المطعم. راجع اللغتين مع فريقك.",
              ],
              [
                "Give every table a QR",
                "رمز QR لكل طاولة",
                "Create table codes and download your artwork. Place them where guests can scan.",
                "أنشئ رموز الطاولات وحمّل تصاميمها. ضعها حيث يستطيع الضيوف مسحها.",
              ],
              [
                "Bring your team together",
                "اربط فريق العمل",
                "Rehearse the journey with your kitchen and floor team, then open for orders.",
                "جرّب الرحلة مع فريق المطبخ والصالة، ثم ابدأ استقبال الطلبات.",
              ],
            ].map(([en, arabic, desc, descAr], i) => (
              <li key={en}>
                <span>{String(i + 1).padStart(2, "0")}</span>
                <div>
                  <h3>{t(en, arabic)}</h3>
                  <p>{t(desc, descAr)}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
        <section id="pricing" className={styles.pricing}>
          <div className={styles.centerHeading}>
            <p className={styles.eyebrow}>
              {t("SIMPLE PLANS. ROOM TO GROW.", "باقات بسيطة. ومساحة للنمو.")}
            </p>
            <h2>{t("Good service starts here.", "الخدمة الجيدة تبدأ هنا.")}</h2>
            <p>
              {t(
                "A flat subscription. No Trayza commission on your orders.",
                "اشتراك ثابت. بدون عمولة تريزا على طلباتك.",
              )}
            </p>
          </div>
          <div
            className={styles.billing}
            role="group"
            aria-label={t("Billing period", "فترة الفوترة")}
          >
            <button
              aria-pressed={!annual}
              onClick={() => {
                setAnnual(false);
                requestKey.current = null;
              }}
            >
              {t("Monthly", "شهري")}
            </button>
            <button
              aria-pressed={annual}
              onClick={() => {
                setAnnual(true);
                requestKey.current = null;
              }}
            >
              {t("Yearly", "سنوي")}
            </button>
          </div>
          <div className={styles.plans}>
            {plans.map((p) => (
              <article
                key={p.id}
                className={`${styles.plan} ${p.id === "service" ? styles.recommended : ""}`}
              >
                {p.id === "service" && (
                  <span className={styles.recommendedLabel}>
                    {t("OUR RECOMMENDATION", "الباقة الموصى بها")}
                  </span>
                )}
                <h3>{p.name[lang]}</h3>
                <p>{p.description[lang]}</p>
                {(annual ? p.annual : p.monthly) !== null &&
                  offers
                    .filter((offer) => offer.plan_codes.includes(p.id))
                    .map((offer) => (
                      <div className={styles.planOffer} key={offer.id}>
                        <span className={styles.saleBadge}>
                          {offer.kind === "percent"
                            ? t(`${offer.value}% OFF`, `خصم ${offer.value}%`)
                            : t(
                                `AED ${offer.value / 100} OFF`,
                                `خصم ${offer.value / 100} د.إ`,
                              )}
                        </span>
                        <p>
                          {t("Use code", "استخدم الرمز")}{" "}
                          <bdi>{offer.code}</bdi>
                          {" · "}
                          {offer.duration === "forever"
                            ? t("Every invoice", "كل فاتورة")
                            : offer.duration === "once"
                              ? t("First invoice", "الفاتورة الأولى")
                              : t(
                                  `For ${offer.months} months`,
                                  `لمدة ${offer.months} أشهر`,
                                )}
                          {offer.first_purchase &&
                            t(
                              " · First purchase only",
                              " · لأول عملية شراء فقط",
                            )}
                        </p>
                      </div>
                    ))}
                <div className={styles.price} aria-live="polite">
                  {(annual ? p.annual : p.monthly) === null ? (
                    <strong className={styles.customPrice}>
                      {t("Let’s talk", "لنتحدث")}
                    </strong>
                  ) : (
                    <>
                      <span>{t("AED", "د.إ")}</span>
                      <strong>
                        {(annual ? p.annual : p.monthly)?.toLocaleString(
                          "en-US",
                        )}
                      </strong>
                      <small>
                        {annual ? t("/ year", "/ سنة") : t("/ month", "/ شهر")}
                      </small>
                    </>
                  )}
                </div>
                <p className={styles.priceNote}>
                  {p.monthly === null
                    ? t(
                        "A quote shaped around your venues",
                        "عرض سعر يناسب منشآتك",
                      )
                    : annual
                      ? t(
                          "Per location · billed yearly",
                          "لكل فرع · يُدفع سنوياً",
                        )
                      : t(
                          "Per location · billed monthly",
                          "لكل فرع · يُدفع شهرياً",
                        )}
                </p>
                {(annual ? p.annual : p.monthly) !== null ? (
                  <a
                    className={
                      p.id === "service" ? styles.button : styles.outlineButton
                    }
                    href={`/subscribe?plan=${encodeURIComponent(p.id)}&interval=${annual ? "year" : "month"}${ar ? "&lang=ar" : ""}`}
                  >
                    {t(
                      `Subscribe to ${p.name[0]}`,
                      `اشترك في باقة ${p.name[1]}`,
                    )}
                    <ArrowUpRight size={17} />
                  </a>
                ) : (
                  <button
                    className={styles.outlineButton}
                    onClick={() => selectPlan(p.id)}
                  >
                    {t("Discuss your venues", "ناقش احتياجات منشآتك")}
                    <ArrowUpRight size={17} />
                  </button>
                )}
                <ul>
                  {p.features.map((f) => (
                    <li key={f[0]}>
                      <Check size={17} aria-hidden="true" />
                      {f[lang]}
                    </li>
                  ))}
                </ul>
                {p.id === "menu" && (
                  <p className={styles.priceNote}>
                    {t(
                      "Ordering, kitchen workflows and operational reporting require Service.",
                      "الطلبات وإدارة المطبخ وتقارير التشغيل تتطلب باقة الخدمة.",
                    )}
                  </p>
                )}
              </article>
            ))}
          </div>
          <p className={styles.pricingFine}>
            {!pricingReady &&
              t(
                "Current prices are loading or temporarily unavailable. Contact us for a quote. ",
                "الأسعار الحالية قيد التحميل أو غير متاحة مؤقتاً. تواصل معنا للحصول على عرض. ",
              )}
            {t(
              "Subscribe online to activate your package after payment. Prefer help getting started? Ask about a 14-day assisted trial. Applicable taxes, guest payment-provider fees and optional setup are separate.",
              "اشترك إلكترونياً لتفعيل باقتك بعد الدفع. تحتاج مساعدة؟ اسأل عن تجربة مدعومة لمدة 14 يوماً. الضرائب ورسوم مزوّد دفع الضيوف والإعداد الاختياري منفصلة.",
            )}
          </p>
          {offers.map((offer) => (
            <p key={offer.id} className={styles.pricingFine}>
              {ar ? offer.title_ar : offer.title} ·{" "}
              <strong>{offer.code}</strong> ·{" "}
              <a href="/subscribe">
                {t("View subscription offers", "عرض عروض الاشتراك")}
              </a>
            </p>
          ))}
          <div className={styles.setup}>
            <span>
              <strong>
                {t(
                  "A little help getting started?",
                  "تحتاج مساعدة في البداية؟",
                )}
              </strong>
              <span>
                {t(
                  "Optional menu entry, branding and staff training, scoped to your restaurant.",
                  "إدخال القائمة والهوية وتدريب الموظفين حسب احتياجات مطعمك.",
                )}
              </span>
            </span>
            <strong>
              {t("Setup from AED 499", "الإعداد من 499 درهماً")}
              <small>
                {t(
                  "One-time · quoted before work begins",
                  "مرة واحدة · عرض سعر قبل بدء العمل",
                )}
              </small>
            </strong>
          </div>
        </section>
        <section className={styles.faq} id="faq">
          <div>
            <p className={styles.eyebrow}>
              {t("A FEW GOOD QUESTIONS", "أسئلة شائعة")}
            </p>
            <h2>
              {t("Before we", "قبل أن")}
              <br />
              <em>{t("pull up a chair.", "نبدأ معاً.")}</em>
            </h2>
          </div>
          <div>
            {[
              [
                "Do guests need to download an app?",
                "هل يحتاج الضيوف لتنزيل تطبيق؟",
                "No. They scan a table QR code and open your menu in their phone’s browser.",
                "لا. يمسحون رمز الطاولة ويفتحون القائمة في متصفح الهاتف.",
              ],
              [
                "Can I use my existing equipment?",
                "هل يمكنني استخدام أجهزتي الحالية؟",
                "The guest and staff experiences run in a browser. We’ll review your phones, tablets and network during onboarding. Hardware and physical printing are quoted separately.",
                "تعمل واجهات الضيوف والموظفين في المتصفح. نراجع هواتفك وأجهزتك اللوحية والشبكة أثناء الإعداد. تُسعّر الأجهزة والطباعة بشكل منفصل.",
              ],
              [
                "How do payments work?",
                "كيف تعمل المدفوعات؟",
                "Service includes the cashier workflow. Online payments are available after your restaurant’s merchant account is approved and activated. Provider fees are separate; each checkout is for one restaurant.",
                "تشمل باقة الخدمة متابعة الدفع لدى الكاشير. يتاح الدفع الإلكتروني بعد اعتماد وتفعيل حساب التاجر. رسوم مزوّد الدفع منفصلة، وكل عملية دفع تخص مطعماً واحداً.",
              ],
              [
                "When does my trial begin?",
                "متى تبدأ التجربة؟",
                "Your 14-day assisted trial starts once your menu and team are ready. We agree your plan and setup scope before starting. Submitting this form does not charge you or create a subscription.",
                "تبدأ التجربة المدعومة لمدة 14 يوماً عندما تكون قائمتك وفريقك جاهزين. نتفق على الباقة ونطاق الإعداد أولاً. إرسال النموذج لا يخصم أي مبلغ ولا ينشئ اشتراكاً.",
              ],
              [
                "Can I cancel my subscription?",
                "هل يمكنني إلغاء الاشتراك؟",
                "Cancel renewal at any time from Manage subscription and keep access until the end of your paid term. Upgrades are confirmed through Stripe; downgrades take effect at renewal.",
                "يمكنك طلب الإلغاء قبل التجديد التالي والاستمرار حتى نهاية الفترة المدفوعة. يتم تأكيد شروط الفوترة والإلغاء أثناء الإعداد.",
              ],
            ].map(([en, arabic, desc, descAr]) => (
              <details key={en}>
                <summary>
                  {t(en, arabic)}
                  <Plus className={styles.faqPlus} size={19} />
                  <Minus className={styles.faqMinus} size={19} />
                </summary>
                <p>{t(desc, descAr)}</p>
              </details>
            ))}
          </div>
        </section>
        <section id="contact" className={styles.contact}>
          <div className={styles.contactCopy}>
            <p className={styles.eyebrow}>
              {t("LET’S MEET YOUR RESTAURANT", "لنتعرف على مطعمك")}
            </p>
            <h2>
              {t("Your next great service", "تجربة الخدمة القادمة")}
              <br />
              <em>{t("starts with a hello.", "تبدأ بكلمة أهلاً.")}</em>
            </h2>
            <p>
              {t(
                "Tell us a little about your business. We’ll get in touch to walk you through Trayza and plan your assisted trial.",
                "أخبرنا قليلاً عن عملك. سنتواصل معك لشرح تريزا والتخطيط لتجربتك المدعومة.",
              )}
            </p>
            <ul>
              <li>
                <Check size={18} />
                {t(
                  "A walkthrough for your operation",
                  "شرح يناسب احتياجات منشأتك",
                )}
              </li>
              <li>
                <Check size={18} />
                {t("Clear pricing before you start", "أسعار واضحة قبل البدء")}
              </li>
              <li>
                <Check size={18} />
                {t(
                  "No card needed to enquire",
                  "لا تحتاج بطاقة لإرسال الاستفسار",
                )}
              </li>
            </ul>
            <UtensilsCrossed
              className={styles.contactArt}
              size={100}
              strokeWidth={1}
              aria-hidden="true"
            />
          </div>
          <div className={styles.formCard}>
            {result === "success" ? (
              <div className={styles.success} role="status">
                <span className={styles.featureIcon}>
                  <Check size={30} />
                </span>
                <h3>{t("You’re on our list.", "وصلنا طلبك.")}</h3>
                <p>
                  {t(
                    "Your enquiry has been saved for the Trayza team. We’ll use the contact details you provided to arrange your demo. No subscription has been started.",
                    "تم حفظ طلبك لفريق تريزا. سنتواصل عبر البيانات التي قدمتها لترتيب العرض. لم يبدأ أي اشتراك.",
                  )}
                </p>
                <a href={demo} className={styles.button}>
                  {t("Explore the guest demo", "استكشف تجربة الضيف")}
                  <ArrowUpRight size={18} />
                </a>
              </div>
            ) : (
              <form
                onSubmit={submit}
                onChange={() => {
                  requestKey.current = null;
                }}
              >
                <h3>{t("Let’s find your fit.", "لنجد ما يناسبك.")}</h3>
                <div className={styles.formGrid}>
                  <label htmlFor="contact-name">
                    {t("Your name", "اسمك")}
                    <input
                      id="contact-name"
                      name="name"
                      autoComplete="name"
                      maxLength={100}
                      required
                    />
                  </label>
                  <label htmlFor="contact-email">
                    {t("Work email", "البريد الإلكتروني")}
                    <input
                      id="contact-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      maxLength={254}
                      required
                    />
                  </label>
                  <label htmlFor="contact-restaurant">
                    {t("Restaurant / business", "المطعم / المنشأة")}
                    <input
                      id="contact-restaurant"
                      name="restaurant"
                      autoComplete="organization"
                      maxLength={160}
                      required
                    />
                  </label>
                  <label htmlFor="contact-phone">
                    {t("Phone (optional)", "الهاتف (اختياري)")}
                    <input
                      id="contact-phone"
                      name="phone"
                      type="tel"
                      autoComplete="tel"
                      maxLength={40}
                    />
                  </label>
                  <label htmlFor="contact-locations">
                    {t("Number of locations", "عدد الفروع")}
                    <input
                      id="contact-locations"
                      name="locations"
                      type="number"
                      min={1}
                      max={1000}
                      defaultValue={1}
                      required
                    />
                  </label>
                  <label htmlFor="contact-plan">
                    {t("Interested in", "الباقة المطلوبة")}
                    <select
                      aria-label={t("Interested in", "الباقة المطلوبة")}
                      id="contact-plan"
                      value={plan}
                      onChange={(e) => setPlan(e.target.value)}
                    >
                      {plans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name[lang]}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <label className={styles.fullLabel} htmlFor="contact-billing">
                  {t("Billing preference", "تفضيل الفوترة")}
                  <select
                    aria-label={t("Billing preference", "تفضيل الفوترة")}
                    id="contact-billing"
                    value={annual ? "annual" : "monthly"}
                    onChange={(e) => setAnnual(e.target.value === "annual")}
                  >
                    <option value="monthly">{t("Monthly", "شهري")}</option>
                    <option value="annual">
                      {t("Yearly — 2 months free", "سنوي — شهران مجاناً")}
                    </option>
                  </select>
                </label>
                <label className={styles.fullLabel} htmlFor="contact-message">
                  {t(
                    "Anything we should know? (optional)",
                    "هل لديك تفاصيل إضافية؟ (اختياري)",
                  )}
                  <textarea
                    id="contact-message"
                    name="message"
                    rows={3}
                    maxLength={2000}
                  />
                </label>
                <div className={styles.honeypot} aria-hidden="true">
                  <label>
                    Website
                    <input
                      name="website"
                      tabIndex={-1}
                      autoComplete="off"
                      maxLength={200}
                    />
                  </label>
                </div>
                <label className={styles.consent}>
                  <input type="checkbox" name="consent" required />
                  <span>
                    {t(
                      "I agree that Trayza may store these details and contact me about this enquiry. ",
                      "أوافق على حفظ هذه البيانات والتواصل معي بشأن هذا الطلب. ",
                    )}
                    <a href={`/marketing-privacy${ar ? "?lang=ar" : ""}`}>
                      {t("Privacy details", "تفاصيل الخصوصية")}
                    </a>
                  </span>
                </label>
                {result && (
                  <p role="alert" className={styles.formError}>
                    {result === "limited"
                      ? t(
                          "Too many requests. Please wait 15 minutes and try again.",
                          "طلبات كثيرة. يرجى الانتظار 15 دقيقة ثم المحاولة مجدداً.",
                        )
                      : t(
                          "We couldn’t confirm your enquiry. Your details are still here; please try again.",
                          "تعذر تأكيد حفظ طلبك. بياناتك ما زالت هنا؛ يرجى المحاولة مجدداً.",
                        )}
                  </p>
                )}
                <button
                  type="submit"
                  className={styles.button}
                  disabled={sending}
                >
                  {sending
                    ? t("Sending…", "جارٍ الإرسال…")
                    : t("Request my demo", "اطلب العرض التوضيحي")}
                  <ArrowUpRight size={18} />
                </button>
                <p className={styles.formNote}>
                  {t(
                    "An enquiry, not a payment. We’ll agree the details together.",
                    "هذا استفسار وليس عملية دفع. سنتفق على التفاصيل معاً.",
                  )}
                </p>
              </form>
            )}
          </div>
        </section>
      </main>
      <footer className={styles.footer}>
        <div>
          <a href={ar ? "/?lang=ar" : "/"} className={styles.logo}>
            <img src="/brand/trayza-mark.webp" width="38" height="38" alt="" />
            {t("trayza", "تريزا")}.
          </a>
          <p>{t("Good food. Better connected.", "طعام لذيذ. وتواصل أفضل.")}</p>
        </div>
        <nav aria-label={t("Footer", "روابط التذييل")}>
          <a href="#pricing">{t("Pricing", "الباقات")}</a>
          <a href={`/halls${ar ? "?lang=ar" : ""}`}>
            {t("Find a restaurant", "ابحث عن مطعم")}
          </a>
          <a href={`/marketing-privacy${ar ? "?lang=ar" : ""}`}>
            {t("Privacy", "الخصوصية")}
          </a>
          <a href="/staff">{t("Staff sign in", "دخول الموظفين")}</a>
        </nav>
        <small>
          © {new Date().getFullYear()} {t("Trayza", "تريزا")}
        </small>
      </footer>
    </div>
  );
}
