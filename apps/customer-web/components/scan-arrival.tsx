"use client";
import { useEffect, useState } from "react";
import { Button, Card, Badge } from "@hall/ui";
type Arrival = {
  venue: { name: string; name_ar: string };
  table: { label: string; label_ar: string };
  zone: { name: string; name_ar: string };
  ordering_open: boolean;
  closure_message: string;
};
export default function ScanArrival({ token }: { token: string }) {
  const [ar, setAr] = useState(false),
    [data, setData] = useState<Arrival | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(true);
  const text = (en: string, arabic: string) => (ar ? arabic : en);
  const load = async () => {
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/guest/resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      if (!r.ok) throw new Error(r.status === 404 ? "invalid" : "network");
      setData(await r.json());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    setAr(navigator.language.startsWith("ar"));
    void load();
  }, [token]);
  useEffect(() => {
    document.documentElement.lang = ar ? "ar" : "en";
    document.documentElement.dir = ar ? "rtl" : "ltr";
  }, [ar]);
  return (
    <main
      id="main"
      tabIndex={-1}
      className="arrival"
      dir={ar ? "rtl" : "ltr"}
      lang={ar ? "ar" : "en"}
    >
      <header className="ops-header">
        <a href="/" className="wordmark">{ar ? "تريزا" : "Trayza"}</a>
        <Button variant="secondary" onClick={() => setAr(!ar)}>
          {ar ? "English" : "العربية"}
        </Button>
      </header>
      <div className="arrival-hero">
        <img src="/images/shared-table.png" alt="" />
        <div>
          <p>{text("EVERY KITCHEN. ONE TABLE.", "كل المطاعم. طاولة واحدة.")}</p>
          <h1>{text("Make yourself at home.", "أهلاً بك، تفضل بالجلوس.")}</h1>
        </div>
      </div>
      <div aria-live="polite">
        {busy ? (
          <Card>
            <p>{text("Finding your table…", "جارٍ تحديد طاولتك…")}</p>
          </Card>
        ) : error ? (
          <Card>
            <h2>
              {text(
                error === "invalid"
                  ? "This QR code is unavailable"
                  : "We couldn’t connect",
                error === "invalid" ? "رمز الاستجابة غير متاح" : "تعذر الاتصال",
              )}
            </h2>
            <p>
              {text(
                error === "invalid"
                  ? "Ask a member of the venue team for the current table code."
                  : "Check your connection and try again.",
                error === "invalid"
                  ? "اطلب رمز الطاولة الحالي من فريق القاعة."
                  : "تحقق من اتصالك وحاول مرة أخرى.",
              )}
            </p>
            <Button onClick={load}>{text("Try again", "حاول مرة أخرى")}</Button>
          </Card>
        ) : (
          data && (
            <Card>
              <Badge tone={data.ordering_open ? "success" : "warning"}>
                {text(
                  data.ordering_open ? "Table confirmed" : "Ordering paused",
                  data.ordering_open
                    ? "تم تأكيد الطاولة"
                    : "الطلب متوقف مؤقتاً",
                )}
              </Badge>
              <h2>{ar ? data.venue.name_ar : data.venue.name}</h2>
              <p className="arrival-table">
                {ar ? data.table.label_ar : data.table.label}
              </p>
              <p>{ar ? data.zone.name_ar : data.zone.name}</p>
              <p>
                {data.ordering_open
                  ? text(
                      "The menu is being connected. Please order with venue staff during setup.",
                      "نعمل على ربط القائمة. يرجى الطلب من موظفي القاعة أثناء الإعداد.",
                    )
                  : data.closure_message ||
                    text(
                      "Please check with venue staff for service times.",
                      "يرجى سؤال موظفي القاعة عن أوقات الخدمة.",
                    )}
              </p>
            </Card>
          )
        )}
      </div>
    </main>
  );
}
