import { listHalls, hallPath } from "./hall-directory";
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string; page?: string }>;
}) {
  const params = await searchParams;
  const ar = params.lang === "ar",
    t = (en: string, arabic: string) => (ar ? arabic : en);
  const halls = await listHalls().catch(() => null);
  const pages = Math.max(1, Math.ceil((halls?.length || 0) / 24));
  const page = Math.min(
    pages,
    /^\d+$/.test(params.page || "") ? Math.max(1, Number(params.page)) : 1,
  );
  const pageLink = (number: number) =>
    `/halls?lang=${ar ? "ar" : "en"}&page=${number}`;
  return (
    <main
      id="main"
      tabIndex={-1}
      className="scan-arrival trayza-home"
      lang={ar ? "ar" : "en"}
      dir={ar ? "rtl" : "ltr"}
    >
      <header className="guest-header">
        <span className="wordmark">
          {t("Trayza", "تريزا")}
          <span>
            {t("Every kitchen. One table.", "كل المطاعم. طاولة واحدة.")}
          </span>
        </span>
        <a href={`/halls?lang=${ar ? "en" : "ar"}`}>
          {ar ? "English" : "العربية"}
        </a>
        <a href="/staff">{t("Staff access", "دخول الموظفين")}</a>
      </header>
      <section className="guest-content trayza-intro">
        <div className="trayza-welcome">
          <p className="eyebrow">
            {t("WELCOME TO TRAYZA", "مرحباً بك في تريزا")}
          </p>
          <h1>
            {t("Every craving. One table.", "كل ما تشتهيه. على طاولة واحدة.")}
          </h1>
          <p>
            {t(
              "Scan the QR code on your table to see the kitchens and start your basket.",
              "امسح رمز الطاولة للاطلاع على المطاعم وبدء طلبك.",
            )}
          </p>
          {!ar && (
            <section lang="ar" dir="rtl">
              <h2>مقعد. مسح. وطعام لذيذ.</h2>
              <p>امسح رمز الطاولة للاطلاع على المطاعم وبدء طلبك.</p>
            </section>
          )}
        </div>
        <aside
          className="trayza-brand-card"
          aria-label={t(
            "Trayza — Every kitchen. One table.",
            "تريزا — كل المطاعم. طاولة واحدة.",
          )}
        >
          <img src="/brand/trayza-mark.webp" width="200" height="200" alt="" />
          <strong>{t("Trayza", "تريزا")}</strong>
          <p>
            {t("Good food. Better together.", "طعام لذيذ. ومتعة أكبر معاً.")}
          </p>
          <div className="trayza-steps">
            <span>{t("Scan", "امسح")}</span>
            <span>{t("Choose", "اختر")}</span>
            <span>{t("Enjoy", "استمتع")}</span>
          </div>
        </aside>
        <div className="trayza-directory">
          <nav aria-label={t("Food halls", "قاعات الطعام")}>
            {halls === null ? (
              <p role="status">
                {t(
                  "The hall directory is temporarily unavailable. Please reload to retry.",
                  "دليل القاعات غير متاح مؤقتاً. أعد تحميل الصفحة للمحاولة مجدداً.",
                )}
              </p>
            ) : halls.length === 0 ? (
              <p>
                {t("No halls are published yet.", "لا توجد قاعات منشورة بعد.")}
              </p>
            ) : (
              halls.slice((page - 1) * 24, page * 24).map((hall) => (
                <p key={hall.id}>
                  <a href={`${hallPath(hall.id)}?lang=${ar ? "ar" : "en"}`}>
                    {ar
                      ? `استكشف مطاعم ${hall.name_ar || hall.name} ←`
                      : `Explore ${hall.name} dining →`}
                  </a>{" "}
                  <span>
                    {hall.ordering_open
                      ? t("Ordering enabled", "الطلب متاح")
                      : t("Browse menus", "تصفح القوائم")}
                  </span>
                </p>
              ))
            )}
          </nav>
          {halls && (
            <nav
              aria-label={t("Hall pages", "صفحات القاعات")}
              className="ops-actions"
            >
              {page > 1 && (
                <a href={pageLink(page - 1)}>{t("Previous", "السابق")}</a>
              )}
              <span>
                {t(`Page ${page} of ${pages}`, `الصفحة ${page} من ${pages}`)}
              </span>
              {page < pages && (
                <a href={pageLink(page + 1)}>{t("Next", "التالي")}</a>
              )}
            </nav>
          )}
          <a href={`/policies?lang=${ar ? "ar" : "en"}`}>
            {t("Ordering and privacy information", "معلومات الطلب والخصوصية")}
          </a>
        </div>
      </section>
    </main>
  );
}
