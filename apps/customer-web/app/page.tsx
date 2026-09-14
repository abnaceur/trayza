import { listHalls, hallPath } from "./halls/hall-directory";
export default async function Home({ searchParams }: { searchParams: Promise<{lang?: string}> }) {
  const ar = (await searchParams).lang === "ar",
    t = (en: string, arabic: string) => ar ? arabic : en;
  const halls = await listHalls().catch(() => null);
  return (
    <main id="main" tabIndex={-1} className="scan-arrival" lang={ar ? "ar" : "en"} dir={ar ? "rtl" : "ltr"}>
      <header className="guest-header">
        <span className="wordmark">
          courtyard<span>{t("Every kitchen. One table.", "كل المطاعم. طاولة واحدة.")}</span>
        </span>
        <a href={`/?lang=${ar ? "en" : "ar"}`}>{ar ? "English" : "العربية"}</a>
        <a href="/staff">{t("Staff access", "دخول الموظفين")}</a>
      </header>
      <section className="guest-content">
        <p className="eyebrow">{t("WELCOME TO YOUR FOOD HALL", "مرحباً بك في قاعة الطعام")}</p>
        <h1>{t("A seat. A scan. Something delicious.", "مقعد. مسح. وطعام لذيذ.")}</h1>
        <p>
          {t("Scan the QR code on your table to see the kitchens and start your basket.", "امسح رمز الطاولة للاطلاع على المطاعم وبدء طلبك.")}
        </p>
        {!ar && <section lang="ar" dir="rtl">
          <h2>مقعد. مسح. وطعام لذيذ.</h2>
          <p>امسح رمز الطاولة للاطلاع على المطاعم وبدء طلبك.</p>
        </section>}
        <nav aria-label={t("Food halls", "قاعات الطعام")}>
          {halls === null ? <p role="status">{t("The hall directory is temporarily unavailable. Please reload to retry.", "دليل القاعات غير متاح مؤقتاً. أعد تحميل الصفحة للمحاولة مجدداً.")}</p> : halls.length === 0 ? <p>{t("No halls are published yet.", "لا توجد قاعات منشورة بعد.")}</p> : halls.map((hall) => (
            <p key={hall.id}><a href={`${hallPath(hall.id)}?lang=${ar ? "ar" : "en"}`}>{ar ? `استكشف مطاعم ${hall.name_ar || hall.name} ←` : `Explore ${hall.name} dining →`}</a>{" "}
              <span>{hall.ordering_open ? t("Ordering enabled", "الطلب متاح") : t("Browse menus", "تصفح القوائم")}</span>
            </p>
          ))}
        </nav>
        <a href={`/policies?lang=${ar ? "ar" : "en"}`}>
          {t("Ordering and privacy information", "معلومات الطلب والخصوصية")}
        </a>
      </section>
    </main>
  );
}
