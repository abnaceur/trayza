import type { CSSProperties } from "react";
import {
  ArrowUpRight,
  Search,
  SlidersHorizontal,
  Store,
  QrCode,
} from "lucide-react";
import { listHalls, hallPath } from "./hall-directory";
import styles from "./directory.module.css";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const value = (key: string) =>
    typeof params[key] === "string" ? (params[key] as string) : "";
  const ar = value("lang") === "ar";
  const lang = ar ? "ar" : "en";
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const query = value("q").trim();
  const status = ["ordering", "browse"].includes(value("status"))
    ? value("status")
    : "all";
  const sort = value("sort") === "za" ? "za" : "az";
  const normalize = (text: string) =>
    text
      .normalize("NFKD")
      .replace(/\p{M}|ـ/gu, "")
      .toLocaleLowerCase()
      .trim();
  const halls = await listHalls().catch(() => null);
  const filtered = (halls ?? [])
    .filter(
      (hall) =>
        normalize(`${hall.name} ${hall.name_ar || ""}`).includes(
          normalize(query),
        ) &&
        (status === "all" ||
          (status === "ordering" ? hall.ordering_open : !hall.ordering_open)),
    )
    .sort(
      (a, b) =>
        (ar ? a.name_ar || a.name : a.name).localeCompare(
          ar ? b.name_ar || b.name : b.name,
          lang,
        ) * (sort === "za" ? -1 : 1),
    );
  const pages = Math.max(1, Math.ceil(filtered.length / 24));
  const requestedPage = Number(value("page"));
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? Math.min(pages, requestedPage)
      : 1;
  const url = (overrides: Record<string, string> = {}) => {
    const search = new URLSearchParams({
      lang,
      ...(query ? { q: query } : {}),
      status,
      sort,
      ...overrides,
    });
    return `/halls?${search}`;
  };
  const active = query || status !== "all" || sort !== "az";
  return (
    <main
      id="main"
      tabIndex={-1}
      className={styles.page}
      lang={lang}
      dir={ar ? "rtl" : "ltr"}
    >
      <header className={styles.header}>
        <a className={styles.brand} href="/halls">
          <img src="/brand/trayza-mark.webp" width="44" height="44" alt="" />
          <span>{t("Trayza", "تريزا")}</span>
        </a>
        <nav aria-label={t("Main navigation", "التنقل الرئيسي")}>
          <a href={url({ lang: ar ? "en" : "ar" })} lang={ar ? "en" : "ar"}>
            {ar ? "English" : "العربية"}
          </a>
          <a href="/staff">{t("Staff access", "دخول الموظفين")}</a>
        </nav>
      </header>
      <div className={styles.content}>
        <section className={styles.hero} aria-labelledby="directory-title">
          <div>
            <p className={styles.eyebrow}>
              {t("GOOD FOOD. BETTER TOGETHER.", "طعام لذيذ. ومتعة أكبر معاً.")}
            </p>
            <h1 id="directory-title">
              {t("Find your next", "اكتشف وجهتك")}
              <br />
              <span>{t("favourite table.", "المفضلة القادمة.")}</span>
            </h1>
            <p className={styles.subtitle}>
              {t(
                "Explore our food halls and discover the kitchens worth coming back for.",
                "استكشف قاعات الطعام واكتشف مطاعم تستحق العودة إليها.",
              )}
            </p>
          </div>
          <aside className={styles.tip}>
            <QrCode size={32} aria-hidden="true" />
            <div>
              <strong>{t("Already at a table?", "هل أنت على الطاولة؟")}</strong>
              <p>
                {t(
                  "Scan your table’s QR code to choose your dishes and start an order.",
                  "امسح رمز الطاولة لاختيار أطباقك وبدء الطلب.",
                )}
              </p>
            </div>
          </aside>
        </section>
        <section aria-labelledby="explore-title">
          <div className={styles.sectionHeading}>
            <h2 id="explore-title">
              {t("Explore food halls", "استكشف قاعات الطعام")}
            </h2>
            <span>{t("A place for every craving", "مكان لكل ما تشتهيه")}</span>
          </div>
          <form
            action="/halls"
            method="get"
            className={styles.filters}
            role="search"
            aria-label={t("Find a food hall", "ابحث عن قاعة طعام")}
          >
            <input type="hidden" name="lang" value={lang} />
            <label className={styles.search}>
              <span>{t("Search halls", "البحث عن قاعات")}</span>
              <div>
                <Search size={20} aria-hidden="true" />
                <input
                  type="search"
                  name="q"
                  defaultValue={query}
                  placeholder={t("Search by hall name…", "ابحث باسم القاعة…")}
                />
              </div>
            </label>
            <label>
              <span>{t("Ordering availability", "إمكانية الطلب")}</span>
              <select name="status" defaultValue={status}>
                <option value="all">{t("All halls", "جميع القاعات")}</option>
                <option value="ordering">
                  {t("Ordering enabled", "الطلب متاح")}
                </option>
                <option value="browse">
                  {t("Browse menus only", "تصفح القوائم فقط")}
                </option>
              </select>
            </label>
            <label>
              <span>{t("Sort by", "ترتيب حسب")}</span>
              <select name="sort" defaultValue={sort}>
                <option value="az">{t("Name: A–Z", "الاسم: أ–ي")}</option>
                <option value="za">{t("Name: Z–A", "الاسم: ي–أ")}</option>
              </select>
            </label>
            <button type="submit">
              <SlidersHorizontal size={18} aria-hidden="true" />
              {t("Find halls", "ابحث")}
            </button>
          </form>
          <div className={styles.results}>
            <p role="status">
              {halls === null
                ? t("Directory unavailable", "الدليل غير متاح")
                : t(
                    `${filtered.length} food hall${filtered.length === 1 ? "" : "s"} found`,
                    `تم العثور على ${filtered.length} قاعة طعام`,
                  )}
              {query && <> · “{query}”</>}
            </p>
            {active && (
              <a href={`/halls?lang=${lang}`}>
                {t("Clear filters", "مسح عوامل التصفية")}
              </a>
            )}
          </div>
          {halls === null ? (
            <div className={styles.empty}>
              <Store aria-hidden="true" />
              <h3>{t("We couldn’t load the halls", "تعذر تحميل القاعات")}</h3>
              <p>
                {t(
                  "Please try again in a moment.",
                  "يرجى المحاولة مرة أخرى بعد قليل.",
                )}
              </p>
              <a href={url()}>{t("Try again", "حاول مجدداً")}</a>
            </div>
          ) : filtered.length === 0 ? (
            <div className={styles.empty}>
              <Search aria-hidden="true" />
              <h3>
                {halls.length
                  ? t("No halls match your search", "لا توجد قاعات تطابق بحثك")
                  : t(
                      "More good food is on the way",
                      "المزيد من الطعام اللذيذ قريباً",
                    )}
              </h3>
              <p>
                {halls.length
                  ? t(
                      "Try another name or change the availability filter.",
                      "جرب اسماً آخر أو غيّر عامل تصفية إمكانية الطلب.",
                    )
                  : t(
                      "Food halls will appear here once published.",
                      "ستظهر قاعات الطعام هنا بمجرد نشرها.",
                    )}
              </p>
              {active && (
                <a href={`/halls?lang=${lang}`}>
                  {t("Show all halls", "عرض جميع القاعات")}
                </a>
              )}
            </div>
          ) : (
            <div className={styles.grid}>
              {filtered.slice((page - 1) * 24, page * 24).map((hall) => (
                <a
                  key={hall.id}
                  className={styles.card}
                  href={`${hallPath(hall.id)}?lang=${lang}`}
                  style={
                    {
                      "--hall-accent": /^#[0-9a-f]{6}$/i.test(hall.accent_color)
                        ? hall.accent_color
                        : "#376653",
                    } as CSSProperties
                  }
                >
                  <div className={styles.cardArt}>
                    <Store size={42} strokeWidth={1.4} aria-hidden="true" />
                    <span className={styles.artLabel}>
                      {t(
                        "EVERY KITCHEN. ONE TABLE.",
                        "كل المطاعم. طاولة واحدة.",
                      )}
                    </span>
                  </div>
                  <div className={styles.cardBody}>
                    <span
                      className={
                        hall.ordering_open ? styles.available : styles.browse
                      }
                    >
                      <i />
                      {hall.ordering_open
                        ? t("Ordering enabled", "الطلب متاح")
                        : t("Browse menus", "تصفح القوائم")}
                    </span>
                    <h3>{ar ? hall.name_ar || hall.name : hall.name}</h3>
                    <p>
                      {t(
                        "Discover the kitchens and find your favourites.",
                        "اكتشف المطاعم واختر أطباقك المفضلة.",
                      )}
                    </p>
                    <div className={styles.cardAction}>
                      {t("Explore restaurants", "استكشف المطاعم")}
                      <ArrowUpRight size={20} aria-hidden="true" />
                    </div>
                  </div>
                </a>
              ))}
            </div>
          )}
          {pages > 1 && (
            <nav
              className={styles.pagination}
              aria-label={t("Hall pages", "صفحات القاعات")}
            >
              {page > 1 ? (
                <a href={url({ page: String(page - 1) })}>
                  {t("Previous", "السابق")}
                </a>
              ) : (
                <span />
              )}
              <span>
                {t(`Page ${page} of ${pages}`, `الصفحة ${page} من ${pages}`)}
              </span>
              {page < pages ? (
                <a href={url({ page: String(page + 1) })}>
                  {t("Next", "التالي")}
                </a>
              ) : (
                <span />
              )}
            </nav>
          )}
        </section>
        <footer className={styles.footer}>
          <span>
            {t("Every kitchen. One table.", "كل المطاعم. طاولة واحدة.")}
          </span>
          <a href={`/policies?lang=${lang}`}>
            {t("Ordering & privacy", "الطلب والخصوصية")}
          </a>
        </footer>
      </div>
    </main>
  );
}
