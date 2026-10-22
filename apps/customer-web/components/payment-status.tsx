"use client";
import { useHallLanguage } from "./use-hall-language";
import { useEffect, useRef, useState } from "react";
import { Button, Card, Money } from "@hall/ui";
import { guestCall, guestError, GuestError } from "../lib/guest-client";
export default function PaymentStatus({ id }: { id: string }) {
  const [ar, setAr] = useHallLanguage(),
    [data, setData] = useState<any>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [returnUrl, setReturnUrl] = useState("");
  const fetching = useRef(false),
    t = (en: string, arabic: string) => (ar ? arabic : en);
  useEffect(() => {
    try {
      setAr(localStorage.getItem("hall-language") === "ar");
      const url = sessionStorage.getItem(`hall-payment-return:${id}`) || "";
      if (/^\/q\/[A-Za-z0-9_-]{43}$/.test(url)) setReturnUrl(url);
    } catch {}
  }, [id]);
  useEffect(() => {
    document.documentElement.lang = ar ? "ar" : "en";
    document.documentElement.dir = ar ? "rtl" : "ltr";
  }, [ar]);
  const refresh = async (outcome?: string) => {
    if (fetching.current) return;
    fetching.current = true;
    setBusy(true);
    try {
      const result = await guestCall<any>("payment", {
        attempt_id: id,
        ...(outcome ? { mock_outcome: outcome } : {}),
      });
      setData(result);
      setError("");
    } catch (e) {
      setError(e instanceof GuestError ? e.code : "TEMPORARILY_UNAVAILABLE");
    } finally {
      fetching.current = false;
      setBusy(false);
    }
  };
  useEffect(() => {
    void refresh();
    const timer = setInterval(() => {
      if (navigator.onLine && document.visibilityState === "visible")
        void refresh();
    }, 5000);
    return () => clearInterval(timer);
  }, [id]);
  const track = async () => {
    setBusy(true);
    try {
      const access = await guestCall<any>("order-access", {
        master_id: data.order_id,
      });
      location.assign(
        `/track/${access.order_id}#token=${access.issued_tracking}`,
      );
    } catch {
      setError("TRACKING_UNAVAILABLE");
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
        <a className="wordmark" href="/">
          Trayza
          <span>
            {t("One table. Every kitchen.", "طاولة واحدة. كل المطاعم.")}
          </span>
        </a>
        <Button variant="ghost" onClick={() => setAr(!ar)}>
          {ar ? "English" : "العربية"}
        </Button>
      </header>
      <div className="ops-content">
        <h1>{t("Your payment", "عملية الدفع")}</h1>
        {error && (
          <p role="alert" className="ui-banner">
            {guestError(error, ar)}
          </p>
        )}
        <Card>
          <div aria-live="polite">
            {!data ? (
              <p>{t("Checking your payment…", "جارٍ التحقق من الدفع…")}</p>
            ) : (
              <>
                <Money amount={data.amount_fils} locale={ar ? "ar" : "en"} />
                {data.provider === "cashier" && <p className="cashier-notice">{data.status === "captured" ? t("Payment received at the cashier.", "تم استلام الدفع عند الكاشير.") : t("Your order is with the kitchen. Please pay at the cashier.", "طلبك لدى المطبخ. يرجى الدفع عند الكاشير.")}</p>}
                {data.provider === "mock" && (
                  <p className="ui-banner">
                    {t(
                      "Training checkout — no real money is charged.",
                      "دفع تدريبي — لن يتم خصم أموال حقيقية.",
                    )}
                  </p>
                )}
                <h2>
                  {data.order_id
                    ? t(
                        `Order #${data.number} is confirmed`,
                        `تم تأكيد الطلب #${data.number}`,
                      )
                    : data.status === "review"
                      ? t(
                          "Venue staff are reviewing your payment",
                          "يراجع موظفو القاعة عملية الدفع",
                        )
                      : ["failed", "cancelled"].includes(data.status)
                        ? t("Payment did not complete", "لم تكتمل عملية الدفع")
                        : t(
                            "Waiting for payment confirmation",
                            "بانتظار تأكيد الدفع",
                          )}
                </h2>
                {!data.order_id &&
                  !["failed", "cancelled"].includes(data.status) && (
                    <p>
                      {t(
                        "Keep this page to check your payment. Your kitchens receive the order after payment is verified.",
                        "احتفظ بهذه الصفحة لمتابعة الدفع. تستلم المطاعم الطلب بعد التحقق من الدفع.",
                      )}
                    </p>
                  )}
              </>
            )}
          </div>
          <div className="ops-actions">
            {data?.order_id ? (
              <Button disabled={busy} onClick={() => void track()}>
                {t("Track your order and receipt", "متابعة الطلب والإيصال")}
              </Button>
            ) : (
              <>
                {data?.checkout_url && data.status === "pending" && (
                  <a className="ui-button" href={data.checkout_url}>
                    {t("Open secure payment", "فتح صفحة الدفع الآمن")}
                  </a>
                )}
                {data?.provider === "mock" &&
                  data.status === "pending" &&
                  ["captured", "failed", "cancelled"].map((v, i) => (
                    <Button
                      key={v}
                      variant={i ? "secondary" : "primary"}
                      disabled={busy}
                      onClick={() => void refresh(v)}
                    >
                      {
                        [
                          t(
                            "Complete training payment",
                            "إكمال الدفع التدريبي",
                          ),
                          t("Simulate declined payment", "محاكاة رفض الدفع"),
                          t("Cancel training payment", "إلغاء الدفع التدريبي"),
                        ][i]
                      }
                    </Button>
                  ))}
                {returnUrl &&
                  ["failed", "cancelled"].includes(data?.status) && (
                    <a href={returnUrl}>
                      {t(
                        "Review basket and retry",
                        "مراجعة السلة والمحاولة مجدداً",
                      )}
                    </a>
                  )}
              </>
            )}
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => void refresh()}
            >
              {t("Check again", "التحقق مجدداً")}
            </Button>
          </div>
        </Card>
      </div>
    </main>
  );
}
