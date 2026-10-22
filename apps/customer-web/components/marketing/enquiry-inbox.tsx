"use client";
import { useEffect, useState } from "react";
import { operationCall, OperationError } from "../../lib/operations-client";
import { useHallLocale } from "../use-hall-language";
import { plans } from "./plans";
import styles from "./marketing.module.css";
type Enquiry = {
  id: string;
  name: string;
  email: string;
  restaurant: string;
  phone: string;
  locations: number;
  plan: string;
  billing: string;
  language: string;
  message: string;
  created_at: string;
};
type Result = {
  enquiries: Enquiry[];
  pagination: { total: number; limit: number; offset: number };
};
export default function EnquiryInbox() {
  const [locale] = useHallLocale(),
    ar = locale === "ar";
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const [data, setData] = useState<Result | null>(null);
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState<number | null>(null);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true;
    setData(null);
    setError(null);
    operationCall<Result>("enquiries", { offset, limit: 24 })
      .then((result) => {
        if (active) setData(result);
      })
      .catch((e: OperationError) => {
        if (active) setError(e.status);
      });
    return () => {
      active = false;
    };
  }, [offset, refresh]);
  return (
    <div className={styles.site} dir={ar ? "rtl" : "ltr"} lang={locale}>
      <main className={styles.demoPage} id="main" tabIndex={-1}>
        <a href="/staff" className={styles.textLink}>
          {t("← Staff workspace", "مساحة الموظفين ←")}
        </a>
        <h1>{t("Demo & plan enquiries", "طلبات العروض والباقات")}</h1>
        <p>
          {t(
            "Platform administrators only. Requests are retained for 180 days; no subscription or payment is created by an enquiry.",
            "لمسؤولي المنصة فقط. تُحفظ الطلبات لمدة 180 يوماً؛ الاستفسار لا ينشئ اشتراكاً أو دفعة.",
          )}
        </p>
        <button
          className={styles.outlineButton}
          style={{ marginTop: 20 }}
          onClick={() => setRefresh((n) => n + 1)}
        >
          {t("Refresh", "تحديث")}
        </button>
        {error ? (
          <p role="alert" style={{ marginTop: 20 }}>
            {[401, 403].includes(error)
              ? t(
                  "Sign in with a platform administrator account and verified MFA to view enquiries.",
                  "سجّل الدخول بحساب مسؤول منصة مع التحقق المتعدد لعرض الطلبات.",
                )
              : t(
                  "Enquiries could not be loaded. Please retry.",
                  "تعذر تحميل الطلبات. يرجى المحاولة مجدداً.",
                )}{" "}
            <a href="/staff">{t("Sign in", "دخول")}</a>
          </p>
        ) : !data ? (
          <p role="status">{t("Loading…", "جارٍ التحميل…")}</p>
        ) : (
          <>
            <p style={{ marginTop: 20 }} role="status">
              {t(
                `${data.pagination.total} enquiries`,
                `${data.pagination.total} طلبات`,
              )}
            </p>
            <div className={styles.demoGrid}>
              {data.enquiries.map((e) => (
                <article className={styles.demoPanel} key={e.id}>
                  <div className={styles.demoPanelBody}>
                    <span className={styles.tableTag}>
                      {new Date(e.created_at).toLocaleString(
                        ar ? "ar-AE" : "en-GB",
                        { timeZone: "Asia/Dubai" },
                      )}{" "}
                      · {t("Dubai time", "توقيت دبي")}
                    </span>
                    <h2>{e.restaurant}</h2>
                    <p>
                      {e.name} · {e.locations} {t("locations", "فروع")}
                    </p>
                    <p style={{ marginTop: 10 }}>
                      {plans.find((p) => p.id === e.plan)?.name[ar ? 1 : 0] || e.plan} ·{" "}
                      {e.billing === "annual"
                        ? t("Yearly", "سنوي")
                        : t("Monthly", "شهري")}{" "}
                      ·{" "}
                      {e.language === "ar"
                        ? t("Arabic", "العربية")
                        : t("English", "الإنجليزية")}
                    </p>
                    <p style={{ overflowWrap: "anywhere", marginTop: 12 }}>
                      {e.email}
                      {e.phone && (
                        <>
                          {" "}
                          · <bdi>{e.phone}</bdi>
                        </>
                      )}
                    </p>
                    {e.message && (
                      <p
                        style={{
                          whiteSpace: "pre-wrap",
                          overflowWrap: "anywhere",
                          marginTop: 18,
                        }}
                      >
                        {e.message}
                      </p>
                    )}
                  </div>
                </article>
              ))}
            </div>
            <nav
              className={styles.heroActions}
              aria-label={t("Enquiry pages", "صفحات الطلبات")}
            >
              <button
                className={styles.outlineButton}
                disabled={offset === 0}
                onClick={() => setOffset(Math.max(0, offset - 24))}
              >
                {t("Previous", "السابق")}
              </button>
              <span>
                {Math.floor(offset / 24) + 1} /{" "}
                {Math.max(1, Math.ceil(data.pagination.total / 24))}
              </span>
              <button
                className={styles.outlineButton}
                disabled={offset + 24 >= data.pagination.total}
                onClick={() => setOffset(offset + 24)}
              >
                {t("Next", "التالي")}
              </button>
            </nav>
          </>
        )}
      </main>
    </div>
  );
}
