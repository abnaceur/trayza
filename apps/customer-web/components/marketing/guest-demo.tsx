"use client";
import { useState } from "react";
import { ArrowLeft, ArrowUpRight, ChefHat, Minus, Plus } from "lucide-react";
import styles from "./marketing.module.css";
const dishes = [
  { name: ["Signature burger", "برغر مميز"], price: 38 },
  { name: ["Fresh orange juice", "عصير برتقال طازج"], price: 18 },
];
export default function GuestDemo({ ar }: { ar: boolean }) {
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const [counts, setCounts] = useState([0, 0]);
  const [stage, setStage] = useState(0);
  const total = counts.reduce(
    (sum, count, i) => sum + count * dishes[i].price,
    0,
  );
  const count = counts.reduce((sum, n) => sum + n, 0);
  const home = ar ? "/?lang=ar" : "/";
  const statuses = [
    t("Waiting for a demo order", "بانتظار طلب تجريبي"),
    t("Order received", "تم استلام الطلب"),
    t("Preparing", "قيد التحضير"),
    t("Ready for table 08", "جاهز للطاولة 08"),
  ];
  return (
    <div
      className={styles.site}
      lang={ar ? "ar" : "en"}
      dir={ar ? "rtl" : "ltr"}
    >
      <header className={styles.header}>
        <a className={styles.logo} href={home}>
          <img src="/brand/trayza-mark.webp" width="40" height="40" alt="" />
          {t("trayza", "تريزا")}.
        </a>
        <a className={styles.textLink} href={ar ? "/demo" : "/demo?lang=ar"}>
          {ar ? "English" : "العربية"}
        </a>
        <a className={styles.textLink} href={home}>
          <ArrowLeft size={17} />
          {t("Back to Trayza", "العودة إلى تريزا")}
        </a>
      </header>
      <main id="main" tabIndex={-1} className={styles.demoPage}>
        <p className={styles.eyebrow}>
          {t("TAKE A SEAT · INTERACTIVE DEMO", "تفضل بالجلوس · تجربة تفاعلية")}
        </p>
        <h1>{t("From your table to the kitchen.", "من طاولتك إلى المطبخ.")}</h1>
        <p>
          {t(
            "Try an illustrative guest journey. This demo stays in your browser: no real order, payment or restaurant is involved.",
            "جرّب رحلة ضيف توضيحية. هذه التجربة محلية في متصفحك ولا تنشئ أي طلب أو دفع حقيقي.",
          )}
        </p>
        <div className={styles.demoGrid}>
          <section className={styles.demoPanel}>
            <img
              src="/images/trayza-shared-table.webp"
              alt={t(
                "Illustrative shared restaurant table",
                "طاولة مطعم توضيحية",
              )}
            />
            <div className={styles.demoPanelBody}>
              <span className={styles.tableTag}>
                {t(
                  "Table 08 · The Courtyard · Fictional venue",
                  "طاولة 08 · ذا كورتيارد · مطعم خيالي",
                )}
              </span>
              <h2>{t("What sounds good?", "ماذا تشتهي؟")}</h2>
              {dishes.map((dish, i) => (
                <div className={styles.dish} key={dish.name[0]}>
                  <span>
                    <strong>{dish.name[ar ? 1 : 0]}</strong>
                    <small>
                      {dish.price} {t("AED", "د.إ")}
                    </small>
                  </span>
                  <div className={styles.demoControls}>
                    <button
                      disabled={!!stage || counts[i] === 0}
                      onClick={() =>
                        setCounts(counts.map((n, j) => (i === j ? n - 1 : n)))
                      }
                      aria-label={t(
                        `Remove ${dish.name[0]}`,
                        `احذف ${dish.name[1]}`,
                      )}
                    >
                      <Minus size={16} />
                    </button>
                    <span aria-live="polite">{counts[i]}</span>
                    <button
                      disabled={!!stage || counts[i] >= 10}
                      onClick={() =>
                        setCounts(counts.map((n, j) => (i === j ? n + 1 : n)))
                      }
                      aria-label={t(
                        `Add ${dish.name[0]}`,
                        `أضف ${dish.name[1]}`,
                      )}
                    >
                      <Plus size={16} />
                    </button>
                  </div>
                </div>
              ))}
              <button
                className={styles.button}
                disabled={!count || !!stage}
                onClick={() => setStage(1)}
              >
                {stage
                  ? t("Demo order sent", "تم إرسال الطلب التجريبي")
                  : t(
                      `Send demo order · AED ${total}`,
                      `أرسل الطلب التجريبي · ${total} د.إ`,
                    )}
              </button>
              <p className={styles.formNote}>
                {t(
                  "Illustrative prices. No charge is made.",
                  "أسعار توضيحية. لا يتم خصم أي مبلغ.",
                )}
              </p>
            </div>
          </section>
          <section className={styles.demoPanel}>
            <div className={styles.demoPanelBody}>
              <span className={styles.featureIcon}>
                <ChefHat />
              </span>
              <p className={styles.eyebrow}>
                {t(
                  "ON THE OTHER SIDE OF THE COUNTER",
                  "على الجانب الآخر من المنضدة",
                )}
              </p>
              <h2>{t("Your kitchen’s view.", "واجهة مطبخك.")}</h2>
              <p>
                {t(
                  "Place a demo order, then move it through the service steps.",
                  "أرسل طلباً تجريبياً ثم انقله بين مراحل الخدمة.",
                )}
              </p>
              <div className={styles.demoTicket} aria-live="polite">
                <strong>{statuses[stage]}</strong>
                {stage > 0 ? (
                  <>
                    <p>{t("Table 08 · Demo #001", "طاولة 08 · تجربة #001")}</p>
                    <ul>
                      {dishes.map(
                        (dish, i) =>
                          counts[i] > 0 && (
                            <li key={dish.name[0]}>
                              {counts[i]} × {dish.name[ar ? 1 : 0]}
                            </li>
                          ),
                      )}
                    </ul>
                    <span className={styles.demoStatus}>
                      {stage === 3
                        ? t("Ready for the floor team", "جاهز لفريق الصالة")
                        : t("Visible to your team", "مرئي لفريقك")}
                    </span>
                  </>
                ) : (
                  <p>
                    {t(
                      "Your order will appear here with its table and item details.",
                      "سيظهر طلبك هنا مع رقم الطاولة وتفاصيل الأطباق.",
                    )}
                  </p>
                )}
              </div>
              {stage > 0 && stage < 3 && (
                <button
                  className={styles.button}
                  onClick={() => setStage(stage + 1)}
                >
                  {stage === 1
                    ? t("Start preparing", "ابدأ التحضير")
                    : t("Mark ready", "حدّد كجاهز")}
                </button>
              )}
              {stage > 0 && (
                <button
                  className={styles.demoReset}
                  onClick={() => {
                    setCounts([0, 0]);
                    setStage(0);
                  }}
                >
                  {t("Reset demo", "إعادة التجربة")}
                </button>
              )}
            </div>
          </section>
        </div>
        <a
          href={`${home}#contact`}
          className={styles.textLink}
          style={{ marginTop: 30 }}
        >
          {t(
            "See how this fits your restaurant",
            "اكتشف كيف تناسب التجربة مطعمك",
          )}
          <ArrowUpRight size={17} />
        </a>
      </main>
    </div>
  );
}
